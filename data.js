/**
 * data.js - マスターデータ・定数定義・エンブレム/国旗SVG・純粋ユーティリティ関数
 * グローバルスコープ共有（index.html で最初に読み込まれる最下層モジュール）
 */

const BENCH_DRAWER_POS_ORDER = {
  'CF': 1, 'ST': 1, 'LW': 2, 'RW': 2,
  'AM': 3, 'LM': 4, 'RM': 4, 'CM': 5, 'DM': 6,
  'LB': 7, 'RB': 7, 'CB': 8,
  'GK': 9
};


const TACTIC_JP_NAMES = {
  possession: 'ポゼッション',
  gegenpress: 'ゲーゲンプレス',
  counter: 'カウンター',
  wingplay: 'ワイドアタック',
  parkthebus: 'ウルトラディフェンス'
};

function getManagerTacticLabel(key) {
  const norm = normalizeTacticKey(key);
  return TACTIC_JP_NAMES[norm] || (TACTICS_DEFINITIONS[norm] && TACTICS_DEFINITIONS[norm].name) || key;
}


// ==========================================================================
// 監督（ヘッドコーチ）＆ 指導陣マスターデータベース
// ==========================================================================

const MANAGER_RANK_DEFINITIONS = {
  S: { label: 'S', title: '世界的名将', minReputation: 6200, buffPerMatch: 0.032, highTrustBonus: 0.015, youthGrowthBonus: 0.25, allGrowthBonus: 0.20, badgeColor: '#7dd3fc' },
  A: { label: 'A', title: '一流指揮官', minReputation: 4500, buffPerMatch: 0.024, highTrustBonus: 0.010, youthGrowthBonus: 0.15, allGrowthBonus: 0.10, badgeColor: '#2ecc71' },
  B: { label: 'B', title: '実力派', minReputation: 0, buffPerMatch: 0.016, highTrustBonus: 0.008, youthGrowthBonus: 0.10, allGrowthBonus: 0.0, badgeColor: '#a3e635' },
  C: { label: 'C', title: '育成・新鋭', minReputation: 0, buffPerMatch: 0.010, highTrustBonus: 0.005, youthGrowthBonus: 0.30, allGrowthBonus: 0.0, badgeColor: '#fbbf24' },
  D: { label: 'D', title: '発展途上', minReputation: 0, buffPerMatch: 0.006, highTrustBonus: 0.003, youthGrowthBonus: 0.15, allGrowthBonus: 0.0, badgeColor: '#fb923c' },
  E: { label: 'E', title: '無名・新人', minReputation: 0, buffPerMatch: 0.003, highTrustBonus: 0.001, youthGrowthBonus: 0.10, allGrowthBonus: 0.0, badgeColor: '#f87171' }
};

const MANAGERS_DATABASE = [
  // --- Sランク（8名：世界的名将） ---
  { rank: 'S', focus: 'tactics', nationality: 'Spain', age: 53, preferredFormation: '4-1-2-3', preferredTactic: 'possession', weeklyWage: 135, bio: '精密なポジショナルプレーと圧倒的ポゼッションを信奉する名将。' },
  { rank: 'S', focus: 'motivation', nationality: 'Germany', age: 57, preferredFormation: '4-3-3', preferredTactic: 'gegenpress', weeklyWage: 130, bio: '電光石火のゲーゲンプレスと情熱的なメンタリティで圧倒する闘将。' },
  { rank: 'S', focus: 'motivation', nationality: 'Italy', age: 65, preferredFormation: '4-3-1-2', preferredTactic: 'possession', weeklyWage: 125, bio: '選手の個性を引き出す柔軟性と数々の栄冠を誇る歴戦の長老。' },
  { rank: 'S', focus: 'tactics', nationality: 'France', age: 52, preferredFormation: '4-3-3', preferredTactic: 'wingplay', weeklyWage: 128, bio: '王者の風格と卓越した戦術眼でビッグマッチを制する歴戦の勝者。' },
  { rank: 'S', focus: 'discipline', nationality: 'Argentina', age: 54, preferredFormation: '4-4-2', preferredTactic: 'parkthebus', weeklyWage: 120, bio: '堅固な4-4ブロックと不屈の闘志で相手を封殺する守備の達人。' },
  { rank: 'S', focus: 'tactics', nationality: 'Spain', age: 54, preferredFormation: '4-3-3', preferredTactic: 'possession', weeklyWage: 118, bio: '妥協なきポゼッションと高強度トレーニングで支配を極める名将。' },
  { rank: 'S', focus: 'discipline', nationality: 'Italy', age: 55, preferredFormation: '3-5-2', preferredTactic: 'counter', weeklyWage: 115, bio: '徹底した戦術規律と強烈なインテンシティで勝点をもぎ取る仕事人。' },
  { rank: 'S', focus: 'tactics', nationality: 'Germany', age: 59, preferredFormation: '4-2-3-1', preferredTactic: 'gegenpress', weeklyWage: 112, bio: '縦への推進力と徹底したゲーゲンプレスを叩き込む強豪指揮官。' },

  // --- Aランク（14名：一流指揮官） ---
  { rank: 'A', focus: 'tactics', nationality: 'Spain', age: 42, preferredFormation: '4-3-3', preferredTactic: 'possession', weeklyWage: 96, bio: '緻密なビルドアップと可変戦術で若手を統率する若き理論派。' },
  { rank: 'A', focus: 'development', nationality: 'Portugal', age: 39, preferredFormation: '3-4-3', preferredTactic: 'counter', weeklyWage: 92, bio: '3バックからのダイナミックな攻守転換で旋風を巻き起こす気鋭。' },
  { rank: 'A', focus: 'tactics', nationality: 'Spain', age: 52, preferredFormation: '4-4-2', preferredTactic: 'counter', weeklyWage: 90, bio: '対戦相手の弱点を徹底分析し勝負所で強さを発揮するカップ戦マイスター。' },
  { rank: 'A', focus: 'tactics', nationality: 'Germany', age: 51, preferredFormation: '3-5-2', preferredTactic: 'possession', weeklyWage: 94, bio: '緻密な構造論と的確な戦術采配で勝利を導く理論派。' },
  { rank: 'A', focus: 'motivation', nationality: 'Portugal', age: 61, preferredFormation: '5-3-2', preferredTactic: 'parkthebus', weeklyWage: 98, bio: '冷徹な守備組織とリアリズムで数々のタイトルを獲得したカリスマ。' },
  { rank: 'A', focus: 'discipline', nationality: 'Italy', age: 57, preferredFormation: '5-3-2', preferredTactic: 'counter', weeklyWage: 88, bio: '勝負どころを見極める「鼻差の勝利」の哲学を持つ勝負師。' },
  { rank: 'A', focus: 'development', nationality: 'England', age: 59, preferredFormation: '4-3-3', preferredTactic: 'possession', weeklyWage: 84, bio: '超ハイラインと超攻撃的スタイルを貫く攻撃サッカーの信念者。' },
  { rank: 'A', focus: 'tactics', nationality: 'Italy', age: 44, preferredFormation: '4-2-3-1', preferredTactic: 'possession', weeklyWage: 84, bio: '後方からのパス回しとサイドのアイソレーションを重んじる新世代。' },
  { rank: 'A', focus: 'motivation', nationality: 'Italy', age: 66, preferredFormation: '3-4-3', preferredTactic: 'gegenpress', weeklyWage: 85, bio: 'ピッチ全域のマンツーマンと怒涛の波状攻撃を繰り出す超攻撃派。' },
  { rank: 'A', focus: 'development', nationality: 'Netherlands', age: 48, preferredFormation: '4-1-2-3', preferredTactic: 'gegenpress', weeklyWage: 88, bio: '高い位置での連動プレスと若手の抜擢で躍進を遂げるオランダ人指揮官。' },
  { rank: 'A', focus: 'tactics', nationality: 'France', age: 49, preferredFormation: '4-2-3-1', preferredTactic: 'wingplay', weeklyWage: 86, bio: '両翼の爆発的スピードを最大限に引き出すワイドアタックの達人。' },
  { rank: 'A', focus: 'discipline', nationality: 'Croatia', age: 53, preferredFormation: '4-3-1-2', preferredTactic: 'counter', weeklyWage: 82, bio: '中盤の密度と勝負強いリアクションサッカーを極めた知将。' },
  { rank: 'A', focus: 'motivation', nationality: 'Argentina', age: 47, preferredFormation: '3-4-3', preferredTactic: 'wingplay', weeklyWage: 85, bio: '情熱的なワイドアタックと選手との強い信頼関係でチームを牽引する。' },
  { rank: 'A', focus: 'development', nationality: 'Spain', age: 44, preferredFormation: '4-1-2-3', preferredTactic: 'possession', weeklyWage: 80, bio: '技術と戦術知性を重視し、下部組織出身者を主力へと育て上げる。' },

  // --- Bランク（18名：実力派） ---
  { rank: 'B', focus: 'motivation', nationality: 'England', age: 47, preferredFormation: '4-3-3', preferredTactic: 'gegenpress', weeklyWage: 72, bio: '運動量とアグレッシブなプレッシングでチームの一体感を高める。' },
  { rank: 'B', focus: 'tactics', nationality: 'Italy', age: 45, preferredFormation: '4-2-3-1', preferredTactic: 'possession', weeklyWage: 74, bio: '自陣深くで誘い出し一気にスペースを攻略するパスサッカーの信奉者。' },
  { rank: 'B', focus: 'discipline', nationality: 'Germany', age: 50, preferredFormation: '3-4-3', preferredTactic: 'gegenpress', weeklyWage: 70, bio: '統率された3バックと鋭利なショートカウンターを得意とする実力者。' },
  { rank: 'B', focus: 'tactics', nationality: 'Portugal', age: 47, preferredFormation: '4-2-3-1', preferredTactic: 'wingplay', weeklyWage: 65, bio: 'ワイドアタックと中盤のバランスに優れた堅実な手腕。' },
  { rank: 'B', focus: 'development', nationality: 'England', age: 52, preferredFormation: '4-3-3', preferredTactic: 'possession', weeklyWage: 62, bio: 'ボール保持と洗練されたパスワークで主導権を握る正統派。' },
  { rank: 'B', focus: 'discipline', nationality: 'Portugal', age: 50, preferredFormation: '5-3-2', preferredTactic: 'counter', weeklyWage: 62, bio: '強固な守備ブロックと一撃必殺のカウンターに特化した守備の職人。' },
  { rank: 'B', focus: 'motivation', nationality: 'England', age: 53, preferredFormation: '4-4-2', preferredTactic: 'counter', weeklyWage: 58, bio: '肉弾戦と魂のディフェンス、直接的なロングボールで耐え抜く武闘派。' },
  { rank: 'B', focus: 'tactics', nationality: 'Denmark', age: 46, preferredFormation: '3-5-2', preferredTactic: 'wingplay', weeklyWage: 64, bio: 'ウイングバックの上下動を軸にデータ分析を駆使するモダン指揮官。' },
  { rank: 'B', focus: 'discipline', nationality: 'Italy', age: 52, preferredFormation: '5-3-2', preferredTactic: 'parkthebus', weeklyWage: 66, bio: 'ペナルティエリアを完全に封鎖する鉄壁の守備戦術を徹底する。' },
  { rank: 'B', focus: 'development', nationality: 'Belgium', age: 43, preferredFormation: '4-2-3-1', preferredTactic: 'possession', weeklyWage: 60, bio: '若手アタッカーの才能を開花させる柔軟な攻撃戦術が持ち味。' },
  { rank: 'B', focus: 'tactics', nationality: 'Netherlands', age: 51, preferredFormation: '4-3-3', preferredTactic: 'wingplay', weeklyWage: 68, bio: '伝統的なワイドアタックとゲーゲンプレスを融合させた攻撃的スタイル。' },
  { rank: 'B', focus: 'motivation', nationality: 'France', age: 48, preferredFormation: '4-4-2', preferredTactic: 'counter', weeklyWage: 63, bio: '2トップの連係と強固な4バックで堅実に勝点を積み上げる。' },
  { rank: 'B', focus: 'discipline', nationality: 'Spain', age: 49, preferredFormation: '4-3-1-2', preferredTactic: 'possession', weeklyWage: 67, bio: '中盤ダイヤモンドで中央を支配し、規律あるプレスバックを課す。' },
  { rank: 'B', focus: 'development', nationality: 'Germany', age: 41, preferredFormation: '3-4-3', preferredTactic: 'gegenpress', weeklyWage: 65, bio: '若手主体のスカッドに圧倒的な走力と連動性を植え付ける。' },
  { rank: 'B', focus: 'motivation', nationality: 'Brazil', age: 50, preferredFormation: '4-1-2-3', preferredTactic: 'wingplay', weeklyWage: 69, bio: '自由な発想とサイドからの個人技突破を奨励する攻撃的指揮官。' },
  { rank: 'B', focus: 'discipline', nationality: 'England', age: 56, preferredFormation: '4-4-2', preferredTactic: 'parkthebus', weeklyWage: 56, bio: '残留争いの経験豊富な堅守のスペシャリスト。セットプレーに強い。' },
  { rank: 'B', focus: 'tactics', nationality: 'Portugal', age: 44, preferredFormation: '3-5-2', preferredTactic: 'counter', weeklyWage: 61, bio: '緻密なブロック守備からの縦に速いカウンターで格上を食う。' },
  { rank: 'B', focus: 'development', nationality: 'Japan', age: 46, preferredFormation: '4-2-3-1', preferredTactic: 'gegenpress', weeklyWage: 58, bio: '組織的な連動プレスと勤勉なハードワークでチーム力を底上げする。' },

  // --- Cランク（12名：育成・新鋭・下位リーグ派） ---
  { rank: 'C', focus: 'development', nationality: 'England', age: 36, preferredFormation: '4-3-3', preferredTactic: 'possession', weeklyWage: 44, bio: 'アカデミー指導から昇格した気鋭の若手育成スペシャリスト。' },
  { rank: 'C', focus: 'motivation', nationality: 'England', age: 49, preferredFormation: '4-4-2', preferredTactic: 'counter', weeklyWage: 40, bio: '下部リーグで実績を積んだ熱血漢。一体感とハードワークが武器。' },
  { rank: 'C', focus: 'discipline', nationality: 'England', age: 54, preferredFormation: '5-3-2', preferredTactic: 'parkthebus', weeklyWage: 38, bio: '徹底した守備意識とリアリズムで格上相手から勝点1を奪い取る。' },
  { rank: 'C', focus: 'development', nationality: 'Spain', age: 37, preferredFormation: '4-1-2-3', preferredTactic: 'possession', weeklyWage: 46, bio: '若手のテクニックとパスワークを伸ばすことに長けた理論派。' },
  { rank: 'C', focus: 'tactics', nationality: 'Germany', age: 38, preferredFormation: '4-2-3-1', preferredTactic: 'gegenpress', weeklyWage: 45, bio: 'データ分析とハイテンポなプレッシングを志向する新世代監督。' },
  { rank: 'C', focus: 'motivation', nationality: 'Portugal', age: 40, preferredFormation: '3-4-3', preferredTactic: 'wingplay', weeklyWage: 42, bio: 'サイドからの積極的な仕掛けでサポーターを沸かせる若き野心家。' },
  { rank: 'C', focus: 'discipline', nationality: 'Italy', age: 48, preferredFormation: '4-3-1-2', preferredTactic: 'counter', weeklyWage: 41, bio: '堅実な守備組織と集中力を切らさない規律指導に定評がある。' },
  { rank: 'C', focus: 'development', nationality: 'Netherlands', age: 39, preferredFormation: '4-3-3', preferredTactic: 'wingplay', weeklyWage: 43, bio: '両翼の若手ウインガーを育成し攻撃的サッカーを展開する。' },
  { rank: 'C', focus: 'motivation', nationality: 'France', age: 43, preferredFormation: '4-2-3-1', preferredTactic: 'counter', weeklyWage: 39, bio: '選手のメンタルケアに優れ、苦境でもロッカールームをまとめる。' },
  { rank: 'C', focus: 'discipline', nationality: 'Argentina', age: 45, preferredFormation: '5-3-2', preferredTactic: 'parkthebus', weeklyWage: 36, bio: '球際の激しさと粘り強い守備ブロックで泥臭く勝利を目指す。' },
  { rank: 'C', focus: 'development', nationality: 'Belgium', age: 37, preferredFormation: '3-5-2', preferredTactic: 'possession', weeklyWage: 42, bio: 'ユーティリティ選手の育成と可変システムに挑む研究熱心な監督。' },
  { rank: 'C', focus: 'tactics', nationality: 'Denmark', age: 42, preferredFormation: '4-4-2', preferredTactic: 'wingplay', weeklyWage: 35, bio: 'シンプルなワイドアタックとクロス攻撃で手堅く戦う実務派。' }
];

/**
 * 指導陣（COACHING STAFF）データベース（全4専門カテゴリ / 各6〜7名・複数ステータス傾向付き）
 */
const COACHES_DATABASE = {
  attacking: [
    { nationality: 'Netherlands', age: 54, rank: 'A', focus: 'coaching', weeklyWage: 35, bio: 'ファーストタッチとフィニッシュの極意を叩き込むストライカー指導の専門家。' },
    { nationality: 'France', age: 48, rank: 'A', focus: 'youthDev', weeklyWage: 33, bio: 'ボックス内での駆け引きと若手FWの得点感覚を開花させる育成派。' },
    { nationality: 'Spain', age: 46, rank: 'A', focus: 'analysis', weeklyWage: 32, bio: '相手の守備ブロックを解剖し攻撃パターンを仕込む戦術分析コーチ。' },
    { nationality: 'Italy', age: 58, rank: 'B', focus: 'analysis', weeklyWage: 24, bio: '狭いスペースでのテクニックとラストパスの精度を高める理論派。' },
    { nationality: 'England', age: 51, rank: 'B', focus: 'coaching', weeklyWage: 23, bio: '冷静な決定力と勝負所での強さを教え込むシュートコーチ。' },
    { nationality: 'Germany', age: 51, rank: 'C', focus: 'coaching', weeklyWage: 14, bio: '実戦的なポジショニングと献身的なプレスを指導する。' },
    { nationality: 'Belgium', age: 43, rank: 'C', focus: 'youthDev', weeklyWage: 13, bio: 'ドリブルでの局面打開と前線への展開を支援する若手育成型。' }
  ],
  defending: [
    { nationality: 'Netherlands', age: 52, rank: 'A', focus: 'coaching', weeklyWage: 34, bio: '圧倒的な対人強度と威圧感で最終ラインに鉄壁の統率力を注入。' },
    { nationality: 'Italy', age: 51, rank: 'A', focus: 'analysis', weeklyWage: 35, bio: '緻密なポジショニングとインターセプトの先読みを徹底指導。' },
    { nationality: 'England', age: 50, rank: 'B', focus: 'coaching', weeklyWage: 23, bio: '屈強な空中戦とフィジカルコンタクトで相手FWを封殺する。' },
    { nationality: 'France', age: 56, rank: 'B', focus: 'youthDev', weeklyWage: 25, bio: 'CBとDMの両対応、若手DFの基礎体格と対人技術を引き上げる。' },
    { nationality: 'Spain', age: 44, rank: 'B', focus: 'analysis', weeklyWage: 22, bio: '粘り強いマンマークと狡猾なラインコントロールを叩き込む。' },
    { nationality: 'Portugal', age: 45, rank: 'C', focus: 'youthDev', weeklyWage: 13, bio: 'サイドバックのポジショニングとカバーリングを基本から指導。' }
  ],
  goalkeeping: [
    { nationality: 'Denmark', age: 58, rank: 'A', focus: 'coaching', weeklyWage: 30, bio: '強烈なキャプテンシーと至近距離セーブでゴールマウスを死守。' },
    { nationality: 'Spain', age: 49, rank: 'A', focus: 'analysis', weeklyWage: 29, bio: 'PKキッカー分析とビルドアップ時の正確な配球を指導する現代派。' },
    { nationality: 'Germany', age: 55, rank: 'B', focus: 'coaching', weeklyWage: 21, bio: '広大な守備範囲と飛び出し、正確なフィードを磨き上げる。' },
    { nationality: 'England', age: 46, rank: 'B', focus: 'youthDev', weeklyWage: 20, bio: '若手GKのステップワークとハイボール処理を丁寧に育成する。' },
    { nationality: 'Italy', age: 51, rank: 'C', focus: 'coaching', weeklyWage: 12, bio: '確実なキャッチングと安定したセービング技術を実直に指導。' },
    { nationality: 'Netherlands', age: 42, rank: 'C', focus: 'youthDev', weeklyWage: 13, bio: 'アカデミー出身GKの足元技術と反射神経を伸ばす育成重視型。' }
  ],
  fitness: [
    { nationality: 'Italy', age: 58, rank: 'A', focus: 'coaching', weeklyWage: 28, bio: '欧州最先端の運動生理学に基づき、怪我予防と90分の運動量を実現。' },
    { nationality: 'Germany', age: 47, rank: 'A', focus: 'analysis', weeklyWage: 27, bio: 'GPSデータと心拍負荷を解析し、連戦時の疲労管理を最適化する。' },
    { nationality: 'France', age: 54, rank: 'B', focus: 'coaching', weeklyWage: 19, bio: '強度の高い持久走と筋力アップで強靭な肉体を作り上げる。' },
    { nationality: 'Spain', age: 43, rank: 'B', focus: 'youthDev', weeklyWage: 18, bio: '成長期選手の身体バランスを整え、怪我に強い体質へ導く。' },
    { nationality: 'England', age: 47, rank: 'C', focus: 'coaching', weeklyWage: 11, bio: '試合後の迅速な疲労回復と柔軟性維持を専門とするフィジカル派。' },
    { nationality: 'Brazil', age: 40, rank: 'C', focus: 'youthDev', weeklyWage: 12, bio: '敏捷性と爆発的なスプリント力を引き出す若手向けコンディショニング。' }
  ]
};

// イングランドリーグ（プレミア相当）全20クラブ定義（全クラブ選択可能・全38節2回戦総当たり）
// 初期資金：£32.0M〜£140.0M（32000〜140000 £K）、サポーター規模、目標順位に差を設定

const CLUB_SHORT_CODES = {
  manchester_b: 'MCB',
  manchester_r: 'MNR',
  liverpool_b: 'LVR',
  northlondon_a: 'NLR',
  london_fc: 'WLB',
  northlondon_w: 'HRW',
  newcastle_u: 'NCK',
  aston_v: 'MLC',
  brighton_g: 'BHG',
  southlondon_p: 'SLE',
  westlondon_c: 'TMW',
  westlondon_b: 'HSR',
  merseyside_b: 'MSB',
  southcoast_c: 'BMC',
  nottingham_r: 'NFR',
  ipswich_t: 'IPB',
  leeds_u: 'LDW',
  sunderland_a: 'SLR',
  coventry_c: 'CVS',
  hull_c: 'HLY',
  // 旧1部クラブ互換用
  eastlondon_h: 'ELC',
  midlands_w: 'WLG',
  leicester_f: 'LCB',
  southampton_s: 'SHR'
};

function getClubShortCode(clubOrId) {
  if (!clubOrId) return 'LFC';
  if (typeof clubOrId === 'object') {
    if (clubOrId.emblem && clubOrId.emblem._customized && clubOrId.emblem.code) {
      return String(clubOrId.emblem.code).slice(0, 4).toUpperCase();
    }
    if (clubOrId.customIdentity && (clubOrId.shortCode || clubOrId.shortName)) {
      return String(clubOrId.shortCode || clubOrId.shortName).slice(0, 4).toUpperCase();
    }
  }
  const id = typeof clubOrId === 'string' ? clubOrId : (clubOrId && clubOrId.id);
  if (typeof clubOrId === 'string' && typeof gameState !== 'undefined' && Array.isArray(gameState.clubs)) {
    const live = gameState.clubs.find(c => c && c.id === clubOrId);
    if (live && live.emblem && live.emblem._customized && live.emblem.code) {
      return String(live.emblem.code).slice(0, 4).toUpperCase();
    }
    if (live && live.customIdentity && (live.shortCode || live.shortName)) {
      return String(live.shortCode || live.shortName).slice(0, 4).toUpperCase();
    }
  }
  if (id && CLUB_SHORT_CODES[id]) return CLUB_SHORT_CODES[id];
  if (typeof clubOrId === 'object' && clubOrId && (clubOrId.shortCode || clubOrId.shortName)) {
    return String(clubOrId.shortCode || clubOrId.shortName).slice(0, 4).toUpperCase();
  }

  // 名前からCLUB_DEFINITIONSを逆引き
  const name = typeof clubOrId === 'string' ? clubOrId : (clubOrId && clubOrId.name);
  if (name) {
    const matched = CLUB_DEFINITIONS.find(c => c.name === name || name.includes(c.name));
    if (matched && CLUB_SHORT_CODES[matched.id]) return CLUB_SHORT_CODES[matched.id];
  }

  // フォールバック: 英数字から3文字抽出
  if (name) {
    const cleaned = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (cleaned.length >= 3) return cleaned.slice(0, 3);
  }
  return (id || 'LFC').slice(0, 3).toUpperCase();
}

/**
 * 欧州20クラブの固有エンブレム定義（形状・3色配色・伝統パターン・固有モチーフ・3文字コード）
 */
const CLUB_EMBLEM_MAP = {
  'manchester_b':  { shape: 'circle',       primaryColor: '#6ba4d9', secondaryColor: '#ffffff', accentColor: '#f5c542', pattern: 'stripes-vertical',  motif: 'ship',         code: 'MCB', symbol: 'MCB' },
  'manchester_r':  { shape: 'crest',        primaryColor: '#da020e', secondaryColor: '#7a0912', accentColor: '#ffe500', pattern: 'split-vertical',    motif: 'trident',      code: 'MNR', symbol: 'MNR' },
  'liverpool_b':   { shape: 'crown-shield', primaryColor: '#c8102e', secondaryColor: '#00b2a9', accentColor: '#f6eb61', pattern: 'solid',             motif: 'wings-flame',  code: 'LVR', symbol: 'LVR' },
  'northlondon_a': { shape: 'crest',        primaryColor: '#ef0107', secondaryColor: '#ffffff', accentColor: '#db9b32', pattern: 'sleeve-split',      motif: 'cannon',       code: 'NLR', symbol: 'NLR' },
  'london_fc':     { shape: 'circle',       primaryColor: '#034694', secondaryColor: '#ffffff', accentColor: '#dba111', pattern: 'ring',              motif: 'lion-stars',   code: 'WLB', symbol: 'WLB' },
  'northlondon_w': { shape: 'hexagon',      primaryColor: '#f4f6f9', secondaryColor: '#132257', accentColor: '#9fb0c7', pattern: 'solid',             motif: 'spurs-tower',  code: 'HRW', symbol: 'HRW' },
  'newcastle_u':   { shape: 'shield',       primaryColor: '#1a1d20', secondaryColor: '#ffffff', accentColor: '#d4af37', pattern: 'stripes-vertical',  motif: 'castle',       code: 'NCK', symbol: 'NCK' },
  'aston_v':       { shape: 'crest',        primaryColor: '#670e36', secondaryColor: '#95bfe5', accentColor: '#fee505', pattern: 'halves-horizontal', motif: 'crown-star',   code: 'MLC', symbol: 'MLC' },
  'brighton_g':    { shape: 'circle',       primaryColor: '#0057b8', secondaryColor: '#ffffff', accentColor: '#ffcc00', pattern: 'stripes-vertical',  motif: 'seagull',      code: 'BHG', symbol: 'BHG' },
  'southlondon_p': { shape: 'crest',        primaryColor: '#1b458f', secondaryColor: '#c4122e', accentColor: '#ffffff', pattern: 'stripes-vertical',  motif: 'eagle',        code: 'SLE', symbol: 'SLE' },
  'westlondon_c':  { shape: 'shield',       primaryColor: '#ffffff', secondaryColor: '#181b20', accentColor: '#cc0000', pattern: 'split-vertical',    motif: 'cross-swords', code: 'TMW', symbol: 'TMW' },
  'westlondon_b':  { shape: 'circle',       primaryColor: '#e30613', secondaryColor: '#ffffff', accentColor: '#181b20', pattern: 'quarters',          motif: 'honeycomb',    code: 'HSR', symbol: 'HSR' },
  'merseyside_b':  { shape: 'crest-tall',   primaryColor: '#003399', secondaryColor: '#ffffff', accentColor: '#f5c542', pattern: 'sash-diagonal',     motif: 'tower-laurel', code: 'MSB', symbol: 'MSB' },
  'southcoast_c':  { shape: 'shield',       primaryColor: '#da291c', secondaryColor: '#14171a', accentColor: '#f5c542', pattern: 'stripes-vertical',  motif: 'wave-star',    code: 'BMC', symbol: 'BMC' },
  'nottingham_r':  { shape: 'circle',       primaryColor: '#dd0000', secondaryColor: '#ffffff', accentColor: '#f5c542', pattern: 'solid',             motif: 'tree-stars',   code: 'NFR', symbol: 'NFR' },
  'ipswich_t':     { shape: 'shield',       primaryColor: '#004494', secondaryColor: '#ffffff', accentColor: '#de2c37', pattern: 'stripes-vertical',  motif: 'castle',       code: 'IPB', symbol: 'IPB' },
  'leeds_u':       { shape: 'crest',        primaryColor: '#ffffff', secondaryColor: '#1d428a', accentColor: '#ffcd00', pattern: 'split-vertical',    motif: 'crown-star',   code: 'LDW', symbol: 'LDW' },
  'sunderland_a':  { shape: 'shield',       primaryColor: '#eb172b', secondaryColor: '#ffffff', accentColor: '#d4af37', pattern: 'stripes-vertical',  motif: 'ship',         code: 'SLR', symbol: 'SLR' },
  'coventry_c':    { shape: 'circle',       primaryColor: '#00a3e0', secondaryColor: '#1d252c', accentColor: '#ffffff', pattern: 'halves-horizontal', motif: 'laurel',       code: 'CVS', symbol: 'CVS' },
  'hull_c':        { shape: 'shield',       primaryColor: '#f7941d', secondaryColor: '#111111', accentColor: '#ffffff', pattern: 'stripes-vertical',  motif: 'star-1',       code: 'HLY', symbol: 'HLY' },
  // 旧1部クラブ互換用
  'eastlondon_h':  { shape: 'shield',       primaryColor: '#7a263a', secondaryColor: '#1bb1e7', accentColor: '#f3d459', pattern: 'chevron',           motif: 'hammers',      code: 'ELC', symbol: 'ELC' },
  'midlands_w':    { shape: 'hexagon',      primaryColor: '#fdb913', secondaryColor: '#1e1b18', accentColor: '#ffffff', pattern: 'diagonal',          motif: 'wolf',         code: 'WLG', symbol: 'WLG' },
  'leicester_f':   { shape: 'circle',       primaryColor: '#003090', secondaryColor: '#fdbe11', accentColor: '#ffffff', pattern: 'ring',              motif: 'cinquefoil',   code: 'LCB', symbol: 'LCB' },
  'southampton_s': { shape: 'crown-shield', primaryColor: '#d71920', secondaryColor: '#ffffff', accentColor: '#f5c542', pattern: 'stripes-vertical',  motif: 'halo-wave',    code: 'SHR', symbol: 'SHR' }
};

/**
 * クラブのHome / Awayユニホームカラー定義
 */
const CLUB_KIT_MAP = {
  'manchester_b':  { home: { primary: '#6cabdd', secondary: '#ffffff' }, away: { primary: '#1c2c5b', secondary: '#f5c542' } },
  'manchester_r':  { home: { primary: '#da020e', secondary: '#ffffff' }, away: { primary: '#1a1d20', secondary: '#f3f4f6' } },
  'liverpool_b':   { home: { primary: '#c8102e', secondary: '#f6eb61' }, away: { primary: '#f4f6f9', secondary: '#00b2a9' } },
  'northlondon_a': { home: { primary: '#ef0107', secondary: '#ffffff' }, away: { primary: '#111827', secondary: '#db9b32' } },
  'london_fc':     { home: { primary: '#034694', secondary: '#ffffff' }, away: { primary: '#f8fafc', secondary: '#034694' } },
  'northlondon_w': { home: { primary: '#f8fafc', secondary: '#132257' }, away: { primary: '#132257', secondary: '#9fb0c7' } },
  'newcastle_u':   { home: { primary: '#1a1d20', secondary: '#ffffff' }, away: { primary: '#047857', secondary: '#ffffff' } },
  'aston_v':       { home: { primary: '#670e36', secondary: '#95bfe5' }, away: { primary: '#f8fafc', secondary: '#670e36' } },
  'brighton_g':    { home: { primary: '#0057b8', secondary: '#ffffff' }, away: { primary: '#facc15', secondary: '#0057b8' } },
  'southlondon_p': { home: { primary: '#1b458f', secondary: '#c4122e' }, away: { primary: '#f8fafc', secondary: '#1b458f' } },
  'westlondon_c':  { home: { primary: '#f8fafc', secondary: '#181b20' }, away: { primary: '#181b20', secondary: '#cc0000' } },
  'westlondon_b':  { home: { primary: '#e30613', secondary: '#ffffff' }, away: { primary: '#38bdf8', secondary: '#1e293b' } },
  'merseyside_b':  { home: { primary: '#003399', secondary: '#ffffff' }, away: { primary: '#f59e0b', secondary: '#003399' } },
  'southcoast_c':  { home: { primary: '#da291c', secondary: '#14171a' }, away: { primary: '#f8fafc', secondary: '#14171a' } },
  'nottingham_r':  { home: { primary: '#dd0000', secondary: '#ffffff' }, away: { primary: '#1e3a8a', secondary: '#f5c542' } },
  'ipswich_t':     { home: { primary: '#004494', secondary: '#ffffff' }, away: { primary: '#f8fafc', secondary: '#de2c37' } },
  'leeds_u':       { home: { primary: '#f8fafc', secondary: '#1d428a' }, away: { primary: '#ffcd00', secondary: '#1d428a' } },
  'sunderland_a':  { home: { primary: '#eb172b', secondary: '#ffffff' }, away: { primary: '#1e293b', secondary: '#d4af37' } },
  'coventry_c':    { home: { primary: '#00a3e0', secondary: '#ffffff' }, away: { primary: '#1d252c', secondary: '#00a3e0' } },
  'hull_c':        { home: { primary: '#f7941d', secondary: '#111111' }, away: { primary: '#f8fafc', secondary: '#111111' } },
  // 旧1部クラブ互換用
  'eastlondon_h':  { home: { primary: '#7a263a', secondary: '#1bb1e7' }, away: { primary: '#f8fafc', secondary: '#7a263a' } },
  'midlands_w':    { home: { primary: '#fdb913', secondary: '#1e1b18' }, away: { primary: '#1e1b18', secondary: '#fdb913' } },
  'leicester_f':   { home: { primary: '#003090', secondary: '#fdbe11' }, away: { primary: '#f8fafc', secondary: '#003090' } },
  'southampton_s': { home: { primary: '#d71920', secondary: '#ffffff' }, away: { primary: '#1e293b', secondary: '#f5c542' } },
  // 欧州メガクラブ
  'madrid':        { home: { primary: '#f8fafc', secondary: '#d4af37' }, away: { primary: '#1e293b', secondary: '#f59e0b' } },
  'barcelona':     { home: { primary: '#a50044', secondary: '#004d98' }, away: { primary: '#facc15', secondary: '#a50044' } },
  'munich':        { home: { primary: '#dc052d', secondary: '#ffffff' }, away: { primary: '#111827', secondary: '#dc052d' } },
  'milano':        { home: { primary: '#fb090b', secondary: '#111827' }, away: { primary: '#f8fafc', secondary: '#fb090b' } },
  'torino':        { home: { primary: '#f8fafc', secondary: '#111827' }, away: { primary: '#1e3a8a', secondary: '#facc15' } },
  'paris':         { home: { primary: '#002b49', secondary: '#da291c' }, away: { primary: '#f8fafc', secondary: '#002b49' } }
};

function parseHexToRgb(hex) {
  const clean = String(hex || '#1e3a8a').replace(/[^0-9a-fA-F]/g, '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : (clean.padEnd(6, '0').slice(0, 6));
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function getColorLuminance(hex) {
  const { r, g, b } = parseHexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function getContrastTextColor(bgHex) {
  return getColorLuminance(bgHex) >= 155 ? '#111827' : '#ffffff';
}

function getColorDistance(hex1, hex2) {
  const c1 = parseHexToRgb(hex1);
  const c2 = parseHexToRgb(hex2);
  const rMean = (c1.r + c2.r) / 2;
  const dr = c1.r - c2.r;
  const dg = c1.g - c2.g;
  const db = c1.b - c2.b;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}

function parseHexToHsl(hex) {
  const { r, g, b } = parseHexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return { h, s, l };
}

function isKitColorClash(hex1, hex2) {
  if (getColorDistance(hex1, hex2) < 200) return true;
  const c1 = parseHexToHsl(hex1);
  const c2 = parseHexToHsl(hex2);
  if (c1.s >= 0.22 && c2.s >= 0.22) {
    const rawHueDiff = Math.abs(c1.h - c2.h) % 360;
    const hueDiff = rawHueDiff > 180 ? 360 - rawHueDiff : rawHueDiff;
    if (hueDiff <= 45 && Math.abs(c1.l - c2.l) <= 0.42) return true;
  }
  return false;
}

function buildDefaultThirdKit(homeKit, awayKit, accentColor) {
  const hPri = (homeKit && homeKit.primary) || '#1e3a8a';
  const aPri = (awayKit && awayKit.primary) || '#f8fafc';
  const candidates = [
    '#111827', '#f8fafc', '#f5c542', '#10b981', '#1d4ed8',
    '#be123c', '#7c3aed', '#0f766e', '#ea580c', '#334155'
  ];
  let bestHex = '#111827';
  let bestMinDist = -1;
  for (const hex of candidates) {
    const dHome = getColorDistance(hex, hPri);
    const dAway = getColorDistance(hex, aPri);
    const minD = Math.min(dHome, dAway);
    if (minD > bestMinDist) {
      bestMinDist = minD;
      bestHex = hex;
    }
  }
  const bLum = getColorLuminance(bestHex);
  let secHex = (accentColor && getColorDistance(bestHex, accentColor) >= 120)
    ? accentColor
    : (bLum >= 145 ? '#111827' : '#f8fafc');
  if (getColorDistance(bestHex, secHex) < 100) {
    secHex = bLum >= 145 ? '#111827' : '#f8fafc';
  }
  const accHex = (accentColor && getColorDistance(bestHex, accentColor) >= 85) ? accentColor : secHex;
  const shortsColor = bLum >= 175 ? secHex : bestHex;
  const socksColor = bestHex;
  return {
    primary: bestHex,
    secondary: secHex,
    accent: accHex,
    shortsColor,
    socksColor,
    pattern: 'solid',
    collar: 'crew',
    sleeve: 'standard'
  };
}

function normalizeKitSideSpec(side, fallbackPrimary, fallbackSecondary, fallbackAccent, fallbackPattern) {
  const pri = (side && side.primary) || fallbackPrimary || '#1e3a8a';
  const sec = (side && side.secondary) || fallbackSecondary || '#ffffff';
  const acc = (side && side.accent) || fallbackAccent || sec;
  return {
    primary: pri,
    secondary: sec,
    accent: acc,
    shortsColor: (side && side.shortsColor) || sec,
    socksColor: (side && side.socksColor) || pri,
    pattern: (side && side.pattern) || fallbackPattern || 'solid',
    collar: (side && side.collar) || 'crew',
    sleeve: (side && side.sleeve) || 'standard',
    _customized: Boolean(side && side._customized)
  };
}

function ensureFullClubKitSpec(rawKit, accentHint) {
  const rawHome = (rawKit && rawKit.home) || { primary: '#1e3a8a', secondary: '#ffffff' };
  const home = normalizeKitSideSpec(rawHome, rawHome.primary, rawHome.secondary, accentHint || rawHome.secondary, rawHome.pattern || 'solid');
  const rawAway = (rawKit && rawKit.away) || (() => {
    const pLum = getColorLuminance(home.primary);
    const sDist = getColorDistance(home.primary, home.secondary);
    let awayPrimary = sDist >= 130 ? home.secondary : (pLum >= 145 ? '#162032' : '#f8fafc');
    if (getColorDistance(home.primary, awayPrimary) < 130) {
      awayPrimary = pLum >= 145 ? '#111827' : '#f8fafc';
    }
    return { primary: awayPrimary, secondary: home.primary };
  })();
  const away = normalizeKitSideSpec(rawAway, rawAway.primary, rawAway.secondary, accentHint || rawAway.secondary, rawAway.pattern || 'solid');
  const defThird = buildDefaultThirdKit(home, away, accentHint || home.accent);
  const third = (rawKit && rawKit.third)
    ? normalizeKitSideSpec(rawKit.third, defThird.primary, defThird.secondary, defThird.accent, rawKit.third.pattern || 'solid')
    : defThird;
  return {
    home,
    away,
    third,
    _customized: Boolean(rawKit && rawKit._customized)
  };
}

function resolveClubKit(clubOrId) {
  let clubObj = null;
  let clubId = '';
  let clubName = '';
  if (typeof clubOrId === 'object' && clubOrId) {
    clubObj = clubOrId;
    clubId = clubOrId.id || '';
    clubName = clubOrId.name || '';
  } else if (typeof clubOrId === 'string') {
    clubId = clubOrId;
    clubName = clubOrId;
    if (typeof gameState !== 'undefined' && Array.isArray(gameState.clubs)) {
      const live = gameState.clubs.find(c => c && (c.id === clubId || c.name === clubName));
      if (live) clubObj = live;
    }
  }

  const embHint = (clubObj && clubObj.emblem) || (clubId && CLUB_EMBLEM_MAP[clubId]) || null;
  const accHint = (embHint && embHint.accentColor) || (clubObj && clubObj.accentColor) || null;

  if (clubObj && clubObj.kit && clubObj.kit.home && clubObj.kit.away) {
    const isCustom = Boolean(
      clubObj.customIdentity ||
      clubObj.kit._customized ||
      clubObj.kit.home._customized ||
      clubObj.kit.away._customized ||
      (clubObj.kit.third && clubObj.kit.third._customized)
    );
    if (isCustom || !clubId || !CLUB_KIT_MAP[clubId]) {
      return ensureFullClubKitSpec(clubObj.kit, accHint);
    }
  }
  if (clubId && CLUB_KIT_MAP[clubId]) {
    return ensureFullClubKitSpec(CLUB_KIT_MAP[clubId], accHint);
  }
  if (clubObj && clubObj.kit && clubObj.kit.home && clubObj.kit.away) {
    return ensureFullClubKitSpec(clubObj.kit, accHint);
  }

  // 名前やIDから既知のクラブを検索
  if (!clubObj || !clubObj.primaryColor) {
    const allBigFive = typeof getAllBigFiveClubs === 'function' ? getAllBigFiveClubs() : [];
    const matched = (typeof gameState !== 'undefined' && Array.isArray(gameState.clubs) && gameState.clubs.find(c => c && (c.id === clubId || c.name === clubName)))
      || (typeof CLUB_DEFINITIONS !== 'undefined' && CLUB_DEFINITIONS.find(c => c.id === clubId || c.name === clubName))
      || allBigFive.find(c => c.id === clubId || c.name === clubName);
    if (matched) {
      if (matched.kit && matched.kit.home && matched.kit.away && (matched.customIdentity || matched.kit._customized)) {
        return ensureFullClubKitSpec(matched.kit, (matched.emblem && matched.emblem.accentColor) || matched.accentColor || accHint);
      }
      if (matched.id && CLUB_KIT_MAP[matched.id]) {
        const mEmb = CLUB_EMBLEM_MAP[matched.id];
        return ensureFullClubKitSpec(CLUB_KIT_MAP[matched.id], (mEmb && mEmb.accentColor) || accHint);
      }
      clubObj = matched;
    }
  }

  const emb = (clubId && CLUB_EMBLEM_MAP[clubId]) ? CLUB_EMBLEM_MAP[clubId] : null;
  const pColor = (clubObj && clubObj.primaryColor) || (emb && emb.primaryColor) || '#1e3a8a';
  const sColor = (clubObj && clubObj.secondaryColor) || (emb && emb.secondaryColor) || '#ffffff';

  const pLum = getColorLuminance(pColor);
  const sDist = getColorDistance(pColor, sColor);
  let awayPrimary = sDist >= 130 ? sColor : (pLum >= 145 ? '#162032' : '#f8fafc');
  if (getColorDistance(pColor, awayPrimary) < 130) {
    awayPrimary = pLum >= 145 ? '#111827' : '#f8fafc';
  }
  const awaySecondary = pColor;

  return ensureFullClubKitSpec({
    home: { primary: pColor, secondary: sColor },
    away: { primary: awayPrimary, secondary: awaySecondary }
  }, (emb && emb.accentColor) || accHint);
}

function pickAutoNonClashKitType(kitSpec, opponentPrimaryHex, preferredOrder = ['home', 'away', 'third']) {
  const spec = ensureFullClubKitSpec(kitSpec);
  for (const kt of preferredOrder) {
    const cand = spec[kt];
    if (cand && !isKitColorClash(opponentPrimaryHex, cand.primary)) {
      return kt;
    }
  }
  return 'fallback';
}

function resolveMatchKits(homeClub, awayClub, options = {}) {
  const opts = options || {};
  const hKitSpec = resolveClubKit(homeClub);
  const aKitSpec = resolveClubKit(awayClub);
  const validTypes = new Set(['home', 'away', 'third']);

  const reqHomeType = validTypes.has(opts.homeKitType) ? opts.homeKitType : 'home';
  const reqAwayType = validTypes.has(opts.awayKitType) ? opts.awayKitType : null;

  const homeCand = hKitSpec[reqHomeType] || hKitSpec.home;
  const homeActive = {
    primary: homeCand.primary,
    secondary: homeCand.secondary,
    accent: homeCand.accent || homeCand.secondary,
    shortsColor: homeCand.shortsColor || homeCand.secondary,
    socksColor: homeCand.socksColor || homeCand.primary,
    pattern: homeCand.pattern || null,
    sleeve: homeCand.sleeve || null,
    collar: homeCand.collar || null,
    text: getContrastTextColor(homeCand.primary),
    kitType: reqHomeType
  };

  let resolvedAwayType = reqAwayType;
  let awayCand = null;
  if (resolvedAwayType && aKitSpec[resolvedAwayType]) {
    awayCand = aKitSpec[resolvedAwayType];
  } else {
    const autoType = pickAutoNonClashKitType(aKitSpec, homeActive.primary, ['home', 'away', 'third']);
    resolvedAwayType = autoType;
    if (autoType !== 'fallback' && aKitSpec[autoType]) {
      awayCand = aKitSpec[autoType];
    } else {
      const hLum = getColorLuminance(homeActive.primary);
      awayCand = hLum >= 140
        ? { primary: '#111827', secondary: '#f5c542', accent: '#f5c542', shortsColor: '#111827', socksColor: '#111827', pattern: 'solid' }
        : { primary: '#f8fafc', secondary: '#1e293b', accent: '#1e293b', shortsColor: '#1e293b', socksColor: '#f8fafc', pattern: 'solid' };
    }
  }

  const awayActive = {
    primary: awayCand.primary,
    secondary: awayCand.secondary,
    accent: awayCand.accent || awayCand.secondary,
    shortsColor: awayCand.shortsColor || awayCand.secondary,
    socksColor: awayCand.socksColor || awayCand.primary,
    pattern: awayCand.pattern || null,
    sleeve: awayCand.sleeve || null,
    collar: awayCand.collar || null,
    text: getContrastTextColor(awayCand.primary),
    kitType: resolvedAwayType
  };

  const gkCandidates = [
    { primary: '#f1c40f', secondary: '#111827' },
    { primary: '#00d2d3', secondary: '#111827' },
    { primary: '#ff6b35', secondary: '#ffffff' },
    { primary: '#a855f7', secondary: '#ffffff' },
    { primary: '#10b981', secondary: '#ffffff' }
  ];

  const pickGkKit = (avoidHexList) => {
    for (const cand of gkCandidates) {
      if (avoidHexList.every(hex => !isKitColorClash(cand.primary, hex))) {
        return { primary: cand.primary, secondary: cand.secondary, text: getContrastTextColor(cand.primary) };
      }
    }
    for (const cand of gkCandidates) {
      if (avoidHexList.every(hex => getColorDistance(cand.primary, hex) >= 120)) {
        return { primary: cand.primary, secondary: cand.secondary, text: getContrastTextColor(cand.primary) };
      }
    }
    return { primary: '#f1c40f', secondary: '#111827', text: '#111827' };
  };

  const homeGk = pickGkKit([homeActive.primary, awayActive.primary]);
  const awayGk = pickGkKit([homeActive.primary, awayActive.primary, homeGk.primary]);

  return {
    home: homeActive,
    away: awayActive,
    homeKitType: reqHomeType,
    awayKitType: resolvedAwayType,
    isClash: isKitColorClash(homeActive.primary, awayActive.primary),
    homeGk,
    awayGk
  };
}

if (typeof window !== 'undefined') {
  window.CLUB_KIT_MAP = CLUB_KIT_MAP;
  window.getColorDistance = getColorDistance;
  window.getContrastTextColor = getContrastTextColor;
  window.buildDefaultThirdKit = buildDefaultThirdKit;
  window.pickAutoNonClashKitType = pickAutoNonClashKitType;
  window.resolveClubKit = resolveClubKit;
  window.resolveMatchKits = resolveMatchKits;
}

let emblemSvgUidCounter = 0;

/**
 * エンブレムカスタマイズ用パーツカタログ（12形状・16柄・31モチーフ・4帯スタイル）
 */
const EMBLEM_PARTS_CATALOG = {
  shapes: [
    { id: 'shield', label: 'クラシック盾' },
    { id: 'crest', label: 'クレスト' },
    { id: 'crown-shield', label: 'クラウン盾' },
    { id: 'circle', label: 'サークル' },
    { id: 'hexagon', label: 'ヘキサゴン' },
    { id: 'crest-tall', label: 'トール盾' },
    { id: 'diamond', label: 'ダイヤ' },
    { id: 'oval', label: 'オーバル' },
    { id: 'ribbon-crest', label: '尖頭リボン盾' },
    { id: 'octagon', label: 'オクタゴン' },
    { id: 'laurel-circle', label: '月桂冠リング' },
    { id: 'classic-banner', label: 'フラット盾' },
    { id: 'wing-shield', label: 'ウィング盾' },
    { id: 'royal-crest', label: 'ロイヤル盾' },
    { id: 'star-wreath', label: 'スターリース' }
  ],
  patterns: [
    { id: 'solid', label: 'ソリッド' },
    { id: 'stripes-vertical', label: '縦ストライプ' },
    { id: 'stripes-horizontal', label: '横ストライプ' },
    { id: 'split-vertical', label: '左右2分割' },
    { id: 'halves-horizontal', label: '上下2分割' },
    { id: 'quarters', label: '4分割' },
    { id: 'sash-diagonal', label: '斜めサッシュ' },
    { id: 'chevron', label: 'V字シェブロン' },
    { id: 'sleeve-split', label: '両サイド帯' },
    { id: 'ring', label: '内周リング' },
    { id: 'pinstripes', label: 'ピンストライプ' },
    { id: 'hoops', label: '太ボーダー' },
    { id: 'cross', label: '十字' },
    { id: 'saltire', label: '斜め十字' },
    { id: 'checkers', label: '市松チェッカー' },
    { id: 'center-band', label: '中央縦帯' },
    { id: 'sunburst', label: 'サンバースト' },
    { id: 'argyle', label: 'アーガイル' },
    { id: 'royal-stripes', label: '金線ストライプ' },
    { id: 'double-chevron', label: 'ダブルV字' }
  ],
  motifs: [
    { id: 'star-1', label: 'ワンスター' },
    { id: 'stars-3', label: 'スリースター' },
    { id: 'crown', label: 'クラウン' },
    { id: 'crown-star', label: '王冠と星' },
    { id: 'laurel', label: '月桂冠' },
    { id: 'lion-stars', label: '獅子王冠' },
    { id: 'eagle', label: 'イーグル' },
    { id: 'phoenix', label: 'フェニックス' },
    { id: 'wolf', label: 'ウルフ' },
    { id: 'seagull', label: 'シーガル' },
    { id: 'wings-flame', label: '翼と炎' },
    { id: 'castle', label: 'キャッスル' },
    { id: 'tower-laurel', label: '塔と月桂' },
    { id: 'spurs-tower', label: '尖塔と玉' },
    { id: 'ship', label: '帆船' },
    { id: 'anchor', label: 'アンカー' },
    { id: 'cannon', label: 'キャノン' },
    { id: 'trident', label: 'トライデント' },
    { id: 'cross-swords', label: '双剣' },
    { id: 'hammers', label: 'ハンマー' },
    { id: 'ball-classic', label: 'フットボール' },
    { id: 'compass', label: 'コンパス' },
    { id: 'flame-torch', label: 'トーチ' },
    { id: 'sunburst', label: 'サンバースト' },
    { id: 'rose', label: 'ローズ' },
    { id: 'tree-stars', label: 'ツリーと星' },
    { id: 'cinquefoil', label: '五弁花' },
    { id: 'honeycomb', label: 'ハニカム' },
    { id: 'wave-star', label: '波と星' },
    { id: 'halo-wave', label: '輪と波' },
    { id: 'twin-lions', label: '双獅子王冠' },
    { id: 'imperial-eagle', label: '双頭イーグル' },
    { id: 'golden-wings', label: '黄金の双翼' },
    { id: 'royal-orb', label: '王冠と宝珠' },
    { id: 'none', label: 'モチーフなし' }
  ],
  banners: [
    { id: 'band', label: '標準帯' },
    { id: 'ribbon', label: 'リボン帯' },
    { id: 'minimal', label: '細枠プレート' },
    { id: 'none', label: '文字なし' }
  ]
};

/**
 * エンブレム・ユニフォーム共通プリセットカラーパレット（欧州クラブ伝統色20色）
 */
const CLUB_DESIGN_COLOR_PALETTE = [
  '#1e3a8a', '#034694', '#0057b8', '#6cabdd', '#00a3e0',
  '#047857', '#2ecc71', '#c8102e', '#ef0107', '#7a263a',
  '#f7941d', '#f5c542', '#fdb913', '#4c1d95', '#831843',
  '#ffffff', '#f8fafc', '#94a3b8', '#1e293b', '#111827'
];

/**
 * 12種のクレスト形状（外枠・クリップパス・内枠ディテール）を構築
 */
function buildEmblemShapeSpec(shape, accentColor) {
  const rimAccent = accentColor || 'rgba(255,255,255,0.45)';
  switch (shape) {
    case 'circle':
      return {
        clip: '<circle cx="50" cy="50" r="44"/>',
        border: `
          <circle cx="50" cy="50" r="45" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-opacity="0.95"/>
          <circle cx="50" cy="50" r="41" fill="none" stroke="rgba(0,0,0,0.48)" stroke-width="1.5"/>
          <circle cx="50" cy="50" r="39.2" fill="none" stroke="${rimAccent}" stroke-width="0.9" stroke-opacity="0.65"/>
        `
      };
    case 'crest':
      return {
        clip: '<path d="M 15 15 Q 50 6 85 15 L 87 50 C 87 76, 50 95, 50 95 C 50 95, 13 76, 13 50 Z"/>',
        border: `
          <path d="M 15 15 Q 50 6 85 15 L 87 50 C 87 76, 50 95, 50 95 C 50 95, 13 76, 13 50 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 19 19 Q 50 11 81 19 L 83 50 C 83 72, 50 89, 50 89 C 50 89, 17 72, 17 50 Z" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.4" stroke-linejoin="round"/>
        `
      };
    case 'crown-shield':
      return {
        clip: '<path d="M 14 19 L 31 10 L 50 18 L 69 10 L 86 19 L 86 52 C 86 77, 50 94, 50 94 C 50 94, 14 77, 14 52 Z"/>',
        border: `
          <path d="M 14 19 L 31 10 L 50 18 L 69 10 L 86 19 L 86 52 C 86 77, 50 94, 50 94 C 50 94, 14 77, 14 52 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 18 22 L 32 15 L 50 22 L 68 15 L 82 22 L 82 51 C 82 72, 50 88, 50 88 C 50 88, 18 72, 18 51 Z" fill="none" stroke="rgba(0,0,0,0.42)" stroke-width="1.4" stroke-linejoin="round"/>
        `
      };
    case 'hexagon':
      return {
        clip: '<path d="M 50 6 L 88 26 L 88 74 L 50 94 L 12 74 L 12 26 Z"/>',
        border: `
          <path d="M 50 6 L 88 26 L 88 74 L 50 94 L 12 74 L 12 26 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 50 11 L 83 28.5 L 83 71.5 L 50 89 L 17 71.5 L 17 28.5 Z" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.4" stroke-linejoin="round"/>
        `
      };
    case 'crest-tall':
      return {
        clip: '<path d="M 29 8 L 71 8 L 87 26 L 87 67 L 50 94 L 13 67 L 13 26 Z"/>',
        border: `
          <path d="M 29 8 L 71 8 L 87 26 L 87 67 L 50 94 L 13 67 L 13 26 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 31 12.5 L 69 12.5 L 82.5 28 L 82.5 64.5 L 50 88.5 L 17.5 64.5 L 17.5 28 Z" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.4" stroke-linejoin="round"/>
        `
      };
    case 'diamond':
      return {
        clip: '<path d="M 50 6 L 92 50 L 50 94 L 8 50 Z"/>',
        border: `
          <path d="M 50 6 L 92 50 L 50 94 L 8 50 Z" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 50 13 L 85 50 L 50 87 L 15 50 Z" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.5" stroke-linejoin="round"/>
        `
      };
    case 'oval':
      return {
        clip: '<ellipse cx="50" cy="50" rx="37" ry="45"/>',
        border: `
          <ellipse cx="50" cy="50" rx="37.5" ry="45.5" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-opacity="0.95"/>
          <ellipse cx="50" cy="50" rx="33.5" ry="41.5" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.4"/>
          <ellipse cx="50" cy="50" rx="31.5" ry="39.5" fill="none" stroke="${rimAccent}" stroke-width="0.9" stroke-opacity="0.65"/>
        `
      };
    case 'ribbon-crest':
      return {
        clip: '<path d="M 14 14 L 50 7 L 86 14 L 82 54 C 80 76, 50 94, 50 94 C 50 94, 20 76, 18 54 Z"/>',
        border: `
          <path d="M 14 14 L 50 7 L 86 14 L 82 54 C 80 76, 50 94, 50 94 C 50 94, 20 76, 18 54 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 18 18 L 50 12 L 82 18 L 78.5 53 C 76.5 72, 50 88, 50 88 C 50 88, 23.5 72, 21.5 53 Z" fill="none" stroke="${rimAccent}" stroke-width="1.3" stroke-opacity="0.75" stroke-linejoin="round"/>
        `
      };
    case 'octagon':
      return {
        clip: '<path d="M 32 8 L 68 8 L 92 32 L 92 68 L 68 92 L 32 92 L 8 68 L 8 32 Z"/>',
        border: `
          <path d="M 32 8 L 68 8 L 92 32 L 92 68 L 68 92 L 32 92 L 8 68 L 8 32 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 34 13 L 66 13 L 87 34 L 87 66 L 66 87 L 34 87 L 13 66 L 13 34 Z" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.4" stroke-linejoin="round"/>
        `
      };
    case 'laurel-circle':
      return {
        clip: '<circle cx="50" cy="50" r="39"/>',
        border: `
          <circle cx="50" cy="50" r="40" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-opacity="0.95"/>
          <circle cx="50" cy="50" r="36" fill="none" stroke="${rimAccent}" stroke-width="1.3" stroke-opacity="0.85"/>
          <path d="M 14 68 C 7 54, 8 36, 17 23 M 86 68 C 93 54, 92 36, 83 23" fill="none" stroke="${rimAccent}" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="3.5 4.2"/>
        `
      };
    case 'classic-banner':
      return {
        clip: '<path d="M 16 14 L 84 14 L 84 48 L 74 75 L 50 93 L 26 75 L 16 48 Z"/>',
        border: `
          <path d="M 16 14 L 84 14 L 84 48 L 74 75 L 50 93 L 26 75 L 16 48 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 20 18 L 80 18 L 80 47 L 70.5 72 L 50 87.5 L 29.5 72 L 20 47 Z" fill="none" stroke="${rimAccent}" stroke-width="1.2" stroke-opacity="0.7" stroke-linejoin="round"/>
        `
      };
    case 'wing-shield':
      return {
        clip: '<path d="M 16 16 Q 50 9 84 16 L 84 52 C 84 75, 50 93, 50 93 C 50 93, 16 75, 16 52 Z"/>',
        border: `
          <path d="M 15 24 L 6 19 L 10 30 L 4 33 L 12 42 L 7 47 L 15 53 M 85 24 L 94 19 L 90 30 L 96 33 L 88 42 L 93 47 L 85 53" fill="none" stroke="${rimAccent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M 16 16 Q 50 9 84 16 L 84 52 C 84 75, 50 93, 50 93 C 50 93, 16 75, 16 52 Z" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-opacity="0.96" stroke-linejoin="round"/>
          <path d="M 20 20 Q 50 14 80 20 L 80 51 C 80 71, 50 87.5, 50 87.5 C 50 87.5, 20 71, 20 51 Z" fill="none" stroke="${rimAccent}" stroke-width="1.4" stroke-opacity="0.88" stroke-linejoin="round"/>
        `
      };
    case 'royal-crest':
      return {
        clip: '<path d="M 15 22 L 28 11 L 40 19 L 50 7 L 60 19 L 72 11 L 85 22 L 85 55 C 85 77, 50 94, 50 94 C 50 94, 15 77, 15 55 Z"/>',
        border: `
          <path d="M 15 22 L 28 11 L 40 19 L 50 7 L 60 19 L 72 11 L 85 22 L 85 55 C 85 77, 50 94, 50 94 C 50 94, 15 77, 15 55 Z" fill="none" stroke="${rimAccent}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M 19 24.5 L 29.5 16 L 40.5 23 L 50 13 L 59.5 23 L 70.5 16 L 81 24.5 L 81 54 C 81 73, 50 88.5, 50 88.5 C 50 88.5, 19 73, 19 54 Z" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-opacity="0.92" stroke-linejoin="round"/>
        `
      };
    case 'star-wreath':
      return {
        clip: '<circle cx="50" cy="50" r="37"/>',
        border: `
          <circle cx="50" cy="50" r="43.5" fill="none" stroke="${rimAccent}" stroke-width="1.5" stroke-dasharray="2.4 5.2" stroke-linecap="round"/>
          <circle cx="50" cy="50" r="38" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-opacity="0.96"/>
          <circle cx="50" cy="50" r="34" fill="none" stroke="${rimAccent}" stroke-width="1.4" stroke-opacity="0.9"/>
          <polygon points="50,3 51.8,7.4 56.5,7.6 52.8,10.5 54,15 50,12.4 46,15 47.2,10.5 43.5,7.6 48.2,7.4" fill="${rimAccent}" stroke="rgba(0,0,0,0.4)" stroke-width="0.6"/>
        `
      };
    default:
      return {
        clip: '<path d="M 14 12 L 86 12 L 86 52 C 86 77, 50 94, 50 94 C 50 94, 14 77, 14 52 Z"/>',
        border: `
          <path d="M 14 12 L 86 12 L 86 52 C 86 77, 50 94, 50 94 C 50 94, 14 77, 14 52 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.95" stroke-linejoin="round"/>
          <path d="M 18 16 L 82 16 L 82 51 C 82 72, 50 88, 50 88 C 50 88, 18 72, 18 51 Z" fill="none" stroke="rgba(0,0,0,0.42)" stroke-width="1.4" stroke-linejoin="round"/>
        `
      };
  }
}

/**
 * 16種の伝統フィールド模様を構築
 */
function buildEmblemPatternSvg(pattern, primaryColor, secondaryColor, accentColor) {
  switch (pattern) {
    case 'stripes':
    case 'stripes-vertical':
      return `
        <rect x="19" y="0" width="13" height="100" fill="${secondaryColor}" opacity="0.92"/>
        <rect x="43.5" y="0" width="13" height="100" fill="${secondaryColor}" opacity="0.92"/>
        <rect x="68" y="0" width="13" height="100" fill="${secondaryColor}" opacity="0.92"/>
      `;
    case 'stripes-horizontal':
      return `
        <rect x="0" y="18" width="100" height="12" fill="${secondaryColor}" opacity="0.92"/>
        <rect x="0" y="44" width="100" height="12" fill="${secondaryColor}" opacity="0.92"/>
        <rect x="0" y="70" width="100" height="12" fill="${secondaryColor}" opacity="0.92"/>
      `;
    case 'pinstripes':
      return `
        <rect x="16" y="0" width="3.5" height="100" fill="${secondaryColor}" opacity="0.88"/>
        <rect x="33" y="0" width="3.5" height="100" fill="${secondaryColor}" opacity="0.88"/>
        <rect x="50" y="0" width="3.5" height="100" fill="${secondaryColor}" opacity="0.88"/>
        <rect x="67" y="0" width="3.5" height="100" fill="${secondaryColor}" opacity="0.88"/>
        <rect x="84" y="0" width="3.5" height="100" fill="${secondaryColor}" opacity="0.88"/>
      `;
    case 'hoops':
      return `
        <rect x="0" y="12" width="100" height="18" fill="${secondaryColor}" opacity="0.92"/>
        <rect x="0" y="46" width="100" height="18" fill="${secondaryColor}" opacity="0.92"/>
        <rect x="0" y="80" width="100" height="18" fill="${secondaryColor}" opacity="0.92"/>
      `;
    case 'split':
    case 'split-vertical':
      return `<rect x="50" y="0" width="50" height="100" fill="${secondaryColor}" opacity="0.95"/>`;
    case 'halves-horizontal':
      return `<rect x="0" y="50" width="100" height="50" fill="${secondaryColor}" opacity="0.95"/>`;
    case 'quarters':
      return `
        <rect x="50" y="0" width="50" height="50" fill="${secondaryColor}" opacity="0.95"/>
        <rect x="0" y="50" width="50" height="50" fill="${secondaryColor}" opacity="0.95"/>
      `;
    case 'diagonal':
    case 'sash-diagonal':
      return `
        <polygon points="0,10 14,0 100,86 86,100" fill="${secondaryColor}" opacity="0.92"/>
        <line x1="8" y1="0" x2="100" y2="92" stroke="${accentColor}" stroke-width="2" opacity="0.65"/>
      `;
    case 'chevron':
    case 'chevron-down':
      return `<path d="M 0 24 L 50 56 L 100 24 L 100 41 L 50 73 L 0 41 Z" fill="${secondaryColor}" opacity="0.95"/>`;
    case 'sleeve-split':
      return `
        <rect x="0" y="0" width="23" height="100" fill="${secondaryColor}" opacity="0.95"/>
        <rect x="77" y="0" width="23" height="100" fill="${secondaryColor}" opacity="0.95"/>
        <line x1="23" y1="0" x2="23" y2="100" stroke="${accentColor}" stroke-width="2" opacity="0.85"/>
        <line x1="77" y1="0" x2="77" y2="100" stroke="${accentColor}" stroke-width="2" opacity="0.85"/>
      `;
    case 'ring':
      return `
        <circle cx="50" cy="50" r="37" fill="none" stroke="${secondaryColor}" stroke-width="5.5" opacity="0.9"/>
        <circle cx="50" cy="50" r="30" fill="${primaryColor}" stroke="${accentColor}" stroke-width="1.6" opacity="0.95"/>
      `;
    case 'cross':
      return `
        <rect x="42" y="0" width="16" height="100" fill="${secondaryColor}" opacity="0.94"/>
        <rect x="0" y="42" width="100" height="16" fill="${secondaryColor}" opacity="0.94"/>
        <rect x="47" y="0" width="6" height="100" fill="${accentColor}" opacity="0.72"/>
        <rect x="0" y="47" width="100" height="6" fill="${accentColor}" opacity="0.72"/>
      `;
    case 'saltire':
      return `
        <polygon points="0,8 8,0 100,92 92,100" fill="${secondaryColor}" opacity="0.92"/>
        <polygon points="92,0 100,8 8,100 0,92" fill="${secondaryColor}" opacity="0.92"/>
      `;
    case 'checkers':
      return [0, 25, 50, 75].map((y, yi) => [0, 25, 50, 75].map((x, xi) =>
        ((xi + yi) % 2 === 1 ? `<rect x="${x}" y="${y}" width="25" height="25" fill="${secondaryColor}" opacity="0.92"/>` : '')
      ).join('')).join('');
    case 'center-band':
      return `
        <rect x="38" y="0" width="24" height="100" fill="${secondaryColor}" opacity="0.94"/>
        <line x1="38" y1="0" x2="38" y2="100" stroke="${accentColor}" stroke-width="2" opacity="0.85"/>
        <line x1="62" y1="0" x2="62" y2="100" stroke="${accentColor}" stroke-width="2" opacity="0.85"/>
      `;
    case 'sunburst': {
      const rays = [];
      for (let i = 0; i < 12; i++) {
        const a1 = (i * 30 - 7) * Math.PI / 180;
        const a2 = (i * 30 + 7) * Math.PI / 180;
        const x1 = (50 + 80 * Math.cos(a1)).toFixed(1);
        const y1 = (50 + 80 * Math.sin(a1)).toFixed(1);
        const x2 = (50 + 80 * Math.cos(a2)).toFixed(1);
        const y2 = (50 + 80 * Math.sin(a2)).toFixed(1);
        rays.push(`<polygon points="50,50 ${x1},${y1} ${x2},${y2}" fill="${i % 2 === 0 ? secondaryColor : accentColor}" opacity="${i % 2 === 0 ? '0.88' : '0.45'}"/>`);
      }
      return `${rays.join('')}<circle cx="50" cy="50" r="16" fill="${primaryColor}" stroke="${accentColor}" stroke-width="1.6" opacity="0.92"/>`;
    }
    case 'argyle': {
      const diamonds = [];
      for (let row = -1; row <= 4; row++) {
        for (let col = -1; col <= 4; col++) {
          const cx = col * 28 + (row % 2 === 0 ? 0 : 14);
          const cy = row * 28;
          diamonds.push(`<polygon points="${cx},${cy - 14} ${cx + 14},${cy} ${cx},${cy + 14} ${cx - 14},${cy}" fill="${secondaryColor}" opacity="0.86"/>`);
        }
      }
      return `
        ${diamonds.join('')}
        <path d="M 0 14 L 86 100 M 28 0 L 100 72 M 0 42 L 58 100 M 56 0 L 100 44 M 100 14 L 14 100 M 72 0 L 0 72 M 100 42 L 42 100 M 44 0 L 0 44" stroke="${accentColor}" stroke-width="1.2" opacity="0.72"/>
      `;
    }
    case 'royal-stripes':
      return `
        <rect x="17" y="0" width="14" height="100" fill="${secondaryColor}" opacity="0.94"/>
        <rect x="43" y="0" width="14" height="100" fill="${secondaryColor}" opacity="0.94"/>
        <rect x="69" y="0" width="14" height="100" fill="${secondaryColor}" opacity="0.94"/>
        <line x1="17" y1="0" x2="17" y2="100" stroke="${accentColor}" stroke-width="1.6" opacity="0.9"/>
        <line x1="31" y1="0" x2="31" y2="100" stroke="${accentColor}" stroke-width="1.6" opacity="0.9"/>
        <line x1="43" y1="0" x2="43" y2="100" stroke="${accentColor}" stroke-width="1.6" opacity="0.9"/>
        <line x1="57" y1="0" x2="57" y2="100" stroke="${accentColor}" stroke-width="1.6" opacity="0.9"/>
        <line x1="69" y1="0" x2="69" y2="100" stroke="${accentColor}" stroke-width="1.6" opacity="0.9"/>
        <line x1="83" y1="0" x2="83" y2="100" stroke="${accentColor}" stroke-width="1.6" opacity="0.9"/>
      `;
    case 'double-chevron':
      return `
        <path d="M 0 18 L 50 48 L 100 18 L 100 32 L 50 62 L 0 32 Z" fill="${secondaryColor}" opacity="0.95"/>
        <path d="M 0 42 L 50 72 L 100 42 L 100 54 L 50 84 L 0 54 Z" fill="${secondaryColor}" opacity="0.95"/>
        <path d="M 0 34 L 50 64 L 100 34" fill="none" stroke="${accentColor}" stroke-width="2.2" opacity="0.9"/>
        <path d="M 0 56 L 50 86 L 100 56" fill="none" stroke="${accentColor}" stroke-width="2.2" opacity="0.9"/>
      `;
    case 'circle-center':
      return `
        <circle cx="50" cy="50" r="24" fill="${secondaryColor}" opacity="0.24"/>
        <circle cx="50" cy="50" r="33" fill="none" stroke="${secondaryColor}" stroke-width="2" opacity="0.5"/>
      `;
    default:
      return `
        <line x1="25" y1="0" x2="25" y2="100" stroke="${secondaryColor}" stroke-width="1.4" opacity="0.22"/>
        <line x1="50" y1="0" x2="50" y2="100" stroke="${secondaryColor}" stroke-width="1.4" opacity="0.22"/>
        <line x1="75" y1="0" x2="75" y2="100" stroke="${secondaryColor}" stroke-width="1.4" opacity="0.22"/>
        <circle cx="50" cy="50" r="33" fill="none" stroke="${secondaryColor}" stroke-width="1.8" opacity="0.3"/>
      `;
  }
}

/**
 * クラブ固有モチーフSVG（上部 y:14〜34、下部 y:67〜85 に配置してバナーと重ならない構成）
 */
function buildEmblemMotifSvg(motif, accentColor, secondaryColor) {
  const c1 = accentColor || '#f5c542';
  const c2 = secondaryColor || '#ffffff';
  const starPath = (cx, cy, r) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i * 36 - 90) * Math.PI / 180;
      const rad = i % 2 === 0 ? r : r * 0.44;
      pts.push(`${(cx + rad * Math.cos(ang)).toFixed(1)},${(cy + rad * Math.sin(ang)).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(' ')}" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.7"/>`;
  };
  const crownTop = `<path d="M 39 32 L 36 21 L 44 26 L 50 18 L 56 26 L 64 21 L 61 32 Z" fill="${c1}" stroke="rgba(0,0,0,0.55)" stroke-width="1.1" stroke-linejoin="round"/>`;
  const threeStarsBottom = `${starPath(37, 74, 4.4)}${starPath(50, 76, 5)}${starPath(63, 74, 4.4)}`;

  switch (motif) {
    case 'none':
      return '';
    case 'ball-classic':
      return `
        <circle cx="50" cy="25" r="7.5" fill="${c2}" stroke="rgba(0,0,0,0.55)" stroke-width="1.1"/>
        <polygon points="50,20.5 54,23.5 52.5,28 47.5,28 46,23.5" fill="#181b20"/>
        <line x1="50" y1="20.5" x2="50" y2="17.5" stroke="#181b20" stroke-width="1"/>
        <line x1="54" y1="23.5" x2="57" y2="22.2" stroke="#181b20" stroke-width="1"/>
        <line x1="46" y1="23.5" x2="43" y2="22.2" stroke="#181b20" stroke-width="1"/>
        ${starPath(41, 75, 4.2)}${starPath(59, 75, 4.2)}
      `;
    case 'phoenix':
      return `
        <path d="M 50 17 L 54 24 L 68 19 L 60 29 L 64 33 L 50 30 L 36 33 L 40 29 L 32 19 L 46 24 Z" fill="${c1}" stroke="rgba(0,0,0,0.5)" stroke-width="0.9" stroke-linejoin="round"/>
        <path d="M 43 70 L 50 82 L 57 70 L 50 75 Z" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
      `;
    case 'anchor':
      return `
        <circle cx="50" cy="19.5" r="2.6" fill="none" stroke="${c1}" stroke-width="1.8"/>
        <line x1="50" y1="22" x2="50" y2="34" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="44" y1="25.5" x2="56" y2="25.5" stroke="${c1}" stroke-width="2" stroke-linecap="round"/>
        <path d="M 41 30 C 43 35, 57 35, 59 30" fill="none" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>
        ${threeStarsBottom}
      `;
    case 'compass':
      return `
        <polygon points="50,15 53.5,23.5 62,25 53.5,26.5 50,35 46.5,26.5 38,25 46.5,23.5" fill="${c1}" stroke="rgba(0,0,0,0.5)" stroke-width="0.8"/>
        <circle cx="50" cy="25" r="2.2" fill="${c2}"/>
        ${starPath(50, 75, 5)}
      `;
    case 'flame-torch':
      return `
        <path d="M 50 16 C 55 21, 55 26, 50 29 C 45 26, 45 21, 50 16 Z" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
        <rect x="48" y="29" width="4" height="6.5" rx="1" fill="${c2}"/>
        ${starPath(39, 75, 4.3)}${starPath(61, 75, 4.3)}
      `;
    case 'rose':
      return `
        <circle cx="50" cy="25" r="6.8" fill="${c1}" stroke="rgba(0,0,0,0.5)" stroke-width="1"/>
        <circle cx="50" cy="25" r="3.4" fill="none" stroke="${c2}" stroke-width="1.3"/>
        <path d="M 38 73 Q 44 69 50 75 Q 56 69 62 73" fill="none" stroke="${c1}" stroke-width="2" stroke-linecap="round"/>
      `;
    case 'sunburst':
      return `
        <circle cx="50" cy="25" r="5" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
        <line x1="50" y1="15.5" x2="50" y2="18.5" stroke="${c1}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="50" y1="31.5" x2="50" y2="34.5" stroke="${c1}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="40.5" y1="25" x2="43.5" y2="25" stroke="${c1}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="56.5" y1="25" x2="59.5" y2="25" stroke="${c1}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="43" y1="18" x2="45.5" y2="20.5" stroke="${c1}" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="57" y1="18" x2="54.5" y2="20.5" stroke="${c1}" stroke-width="1.6" stroke-linecap="round"/>
        ${starPath(50, 75, 5)}
      `;
    case 'ship':
      return `
        <path d="M 41 25 L 49 17 L 49 27 Z M 51 27 L 51 19 L 58 26 Z" fill="${c2}" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
        <path d="M 38 29 L 62 29 L 57 34 L 43 34 Z" fill="${c1}" stroke="rgba(0,0,0,0.55)" stroke-width="1"/>
        ${threeStarsBottom}
      `;
    case 'trident':
      return `
        ${crownTop}
        <path d="M 50 67 L 50 83 M 43 69 L 43 74 C 43 77 57 77 57 74 L 57 69" fill="none" stroke="${c1}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="43,66 40.5,71 45.5,71" fill="${c1}"/>
        <polygon points="50,64 47.5,70 52.5,70" fill="${c1}"/>
        <polygon points="57,66 54.5,71 59.5,71" fill="${c1}"/>
      `;
    case 'wings-flame':
      return `
        <path d="M 50 20 C 46 25 46 31 50 34 C 54 31 54 25 50 20 Z" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.9"/>
        <path d="M 42 29 C 34 27 29 22 27 18 C 33 21 38 24 44 27 Z" fill="${c2}" opacity="0.92"/>
        <path d="M 58 29 C 66 27 71 22 73 18 C 67 21 62 24 56 27 Z" fill="${c2}" opacity="0.92"/>
        ${starPath(42, 74, 4.3)}${starPath(58, 74, 4.3)}
      `;
    case 'cannon':
      return `
        <rect x="36" y="23" width="23" height="5.5" rx="2.5" fill="${c1}" stroke="rgba(0,0,0,0.55)" stroke-width="1"/>
        <circle cx="44" cy="30" r="4.5" fill="${c1}" stroke="rgba(0,0,0,0.6)" stroke-width="1.2"/>
        <circle cx="44" cy="30" r="1.6" fill="#181b20"/>
        <path d="M 58 24 L 64 24.8 L 64 26.8 L 58 27.5 Z" fill="${c1}"/>
        ${starPath(50, 75, 5.2)}
      `;
    case 'lion-stars':
      return `
        ${crownTop}
        ${starPath(37, 74, 4.4)}${starPath(50, 76, 5.2)}${starPath(63, 74, 4.4)}
      `;
    case 'spurs-tower':
      return `
        <path d="M 50 15 L 54 27 L 59 33 L 41 33 L 46 27 Z" fill="${c2}" stroke="rgba(0,0,0,0.45)" stroke-width="1"/>
        <circle cx="50" cy="75" r="6" fill="${c2}" stroke="rgba(0,0,0,0.5)" stroke-width="1.2"/>
        <path d="M 46 73 L 54 73 M 47 77 L 53 77" stroke="#132257" stroke-width="1.2"/>
      `;
    case 'castle':
      return `
        <path d="M 36 33 L 36 22 L 41 22 L 41 25 L 46 25 L 46 21 L 54 21 L 54 25 L 59 25 L 59 22 L 64 22 L 64 33 Z" fill="${c1}" stroke="rgba(0,0,0,0.55)" stroke-width="1.1" stroke-linejoin="round"/>
        ${threeStarsBottom}
      `;
    case 'crown-star':
      return `
        ${crownTop}
        ${starPath(50, 75, 6.2)}
      `;
    case 'seagull':
      return `
        <path d="M 28 29 C 35 21 43 22 50 28 C 57 22 65 21 72 29 C 64 26 56 27 50 32 C 44 27 36 26 28 29 Z" fill="${c2}" stroke="rgba(0,0,0,0.55)" stroke-width="1.1"/>
        <path d="M 35 73 Q 42.5 69 50 73 T 65 73" fill="none" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>
      `;
    case 'hammers':
      return `
        <g stroke="rgba(0,0,0,0.55)" stroke-width="1">
          <line x1="39" y1="33" x2="61" y2="20" stroke="${c1}" stroke-width="2.8" stroke-linecap="round"/>
          <line x1="61" y1="33" x2="39" y2="20" stroke="${c1}" stroke-width="2.8" stroke-linecap="round"/>
          <rect x="56" y="17" width="8" height="4.5" rx="1" transform="rotate(-31 60 19)" fill="${c2}"/>
          <rect x="36" y="17" width="8" height="4.5" rx="1" transform="rotate(31 40 19)" fill="${c2}"/>
        </g>
        ${starPath(50, 75, 4.8)}
      `;
    case 'eagle':
      return `
        <path d="M 31 21 L 44 26 L 50 18 L 56 26 L 69 21 L 60 32 L 50 30 L 40 32 Z" fill="${c2}" stroke="rgba(0,0,0,0.55)" stroke-width="1" stroke-linejoin="round"/>
        ${starPath(42, 74, 4.3)}${starPath(58, 74, 4.3)}
      `;
    case 'cross-swords':
      return `
        <line x1="40" y1="32" x2="60" y2="19" stroke="${c1}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="60" y1="32" x2="40" y2="19" stroke="${c1}" stroke-width="2.6" stroke-linecap="round"/>
        <polygon points="50,67 56,74 50,81 44,74" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.9"/>
      `;
    case 'honeycomb':
      return `
        <polygon points="50,17 57,21 57,29 50,33 43,29 43,21" fill="${c1}" stroke="#ffffff" stroke-width="1.3"/>
        <polygon points="39,23 44,26 44,32 39,35 34,32 34,26" fill="${c1}" opacity="0.85"/>
        <polygon points="61,23 66,26 66,32 61,35 56,32 56,26" fill="${c1}" opacity="0.85"/>
        ${starPath(50, 75, 4.8)}
      `;
    case 'wolf':
      return `
        <polygon points="35,20 43,24 50,21 57,24 65,20 60,33 50,35 40,33" fill="${c2}" stroke="rgba(0,0,0,0.6)" stroke-width="1" stroke-linejoin="round"/>
        <polygon points="41,26 46,28 43,30" fill="#fdb913"/>
        <polygon points="59,26 54,28 57,30" fill="#fdb913"/>
        <path d="M 41 72 L 50 80 L 59 72" fill="none" stroke="${c2}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'tower-laurel':
      return `
        <path d="M 44 33 L 45 21 L 50 16 L 55 21 L 56 33 Z" fill="${c2}" stroke="rgba(0,0,0,0.5)" stroke-width="1"/>
        <path d="M 35 70 C 37 78 44 82 50 82 C 56 82 63 78 65 70" fill="none" stroke="${c1}" stroke-width="2.4" stroke-linecap="round"/>
      `;
    case 'wave-star':
      return `
        ${starPath(50, 26, 5.8)}
        <path d="M 34 73 Q 42 68 50 73 T 66 73" fill="none" stroke="${c1}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M 38 79 Q 44 75 50 79 T 62 79" fill="none" stroke="${c2}" stroke-width="1.8" stroke-linecap="round"/>
      `;
    case 'tree-stars':
      return `
        <circle cx="50" cy="23" r="6.5" fill="${c2}" stroke="rgba(0,0,0,0.45)" stroke-width="1"/>
        <rect x="48.5" y="27" width="3" height="7" fill="${c2}"/>
        ${starPath(42, 74, 4.8)}${starPath(58, 74, 4.8)}
      `;
    case 'cinquefoil':
      return `
        <circle cx="50" cy="21" r="3.4" fill="${c1}"/>
        <circle cx="45" cy="25" r="3.4" fill="${c1}"/>
        <circle cx="55" cy="25" r="3.4" fill="${c1}"/>
        <circle cx="47" cy="30" r="3.4" fill="${c1}"/>
        <circle cx="53" cy="30" r="3.4" fill="${c1}"/>
        <circle cx="50" cy="25.5" r="2.2" fill="#003090"/>
        ${threeStarsBottom}
      `;
    case 'halo-wave':
      return `
        <ellipse cx="50" cy="24" rx="11" ry="3.8" fill="none" stroke="${c1}" stroke-width="2.4"/>
        <path d="M 35 74 Q 42.5 69 50 74 T 65 74" fill="none" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>
      `;
    case 'crown':
      return `${crownTop}${starPath(50, 75, 4.8)}`;
    case 'stars-3':
      return `${starPath(50, 26, 5.2)}${threeStarsBottom}`;
    case 'laurel':
      return `
        ${starPath(50, 26, 5)}
        <path d="M 36 70 C 39 78 45 81 50 81 C 55 81 61 78 64 70" fill="none" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>
      `;
    case 'twin-lions':
      return `
        ${crownTop}
        <path d="M 32 77 C 33 70 38 66 43 68 L 46 73 L 42 82 L 35 82 Z" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.9"/>
        <path d="M 68 77 C 67 70 62 66 57 68 L 54 73 L 58 82 L 65 82 Z" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.9"/>
        ${starPath(50, 76, 4.4)}
      `;
    case 'imperial-eagle':
      return `
        ${crownTop}
        <path d="M 24 70 L 38 67 L 46 73 L 50 69 L 54 73 L 62 67 L 76 70 L 66 78 L 56 76 L 50 84 L 44 76 L 34 78 Z" fill="${c1}" stroke="rgba(0,0,0,0.48)" stroke-width="0.9" stroke-linejoin="round"/>
      `;
    case 'golden-wings':
      return `
        <path d="M 24 27 L 36 22 L 45 28 L 50 23 L 55 28 L 64 22 L 76 27 L 64 33 L 50 30 L 36 33 Z" fill="${c1}" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
        ${starPath(50, 74, 5.2)}
        <path d="M 31 74 C 37 78 43 80 50 80 C 57 80 63 78 69 74" fill="none" stroke="${c2}" stroke-width="1.8" stroke-linecap="round"/>
      `;
    case 'royal-orb':
      return `
        ${crownTop}
        <circle cx="50" cy="75" r="7" fill="${c1}" stroke="rgba(0,0,0,0.5)" stroke-width="0.9"/>
        <line x1="43" y1="75" x2="57" y2="75" stroke="${c2}" stroke-width="1.4"/>
        <line x1="50" y1="68" x2="50" y2="82" stroke="${c2}" stroke-width="1.4"/>
      `;
    default:
      return `${starPath(50, 26, 5.2)}${starPath(50, 75, 4.6)}`;
  }
}

/**
 * クラブオブジェクト・ID・名称から統一エンブレム設定（3文字コード・形状・配色・模様・モチーフ・帯スタイル）を解決する
 */
function resolveClubEmblemConfig(clubOrNameOrId) {
  let clubId = '';
  let clubName = '';
  let clubObj = null;
  let emblemConf = null;

  if (typeof clubOrNameOrId === 'object' && clubOrNameOrId) {
    clubObj = clubOrNameOrId;
    clubId = clubOrNameOrId.id || '';
    clubName = clubOrNameOrId.name || '';
    const hasCustomEmblem = Boolean(clubOrNameOrId.emblem && (clubOrNameOrId.customIdentity || clubOrNameOrId.emblem._customized));
    emblemConf = hasCustomEmblem
      ? clubOrNameOrId.emblem
      : (clubOrNameOrId.emblem || (clubId ? CLUB_EMBLEM_MAP[clubId] : null));
  } else if (typeof clubOrNameOrId === 'string') {
    const keyStr = clubOrNameOrId;
    const allBigFive = typeof getAllBigFiveClubs === 'function' ? getAllBigFiveClubs() : [];
    const matchedClub = (typeof gameState !== 'undefined' && Array.isArray(gameState.clubs) && gameState.clubs.find(c => c && (c.id === keyStr || c.name === keyStr || keyStr.includes(c.name))))
      || null;
    if (matchedClub && matchedClub.emblem && (matchedClub.customIdentity || matchedClub.emblem._customized)) {
      clubObj = matchedClub;
      clubId = matchedClub.id || '';
      clubName = matchedClub.name || keyStr;
      emblemConf = matchedClub.emblem;
    } else if (CLUB_EMBLEM_MAP[keyStr]) {
      clubId = keyStr;
      emblemConf = CLUB_EMBLEM_MAP[keyStr];
    } else {
      clubName = keyStr;
      const fallbackMatched = matchedClub
        || (typeof CLUB_DEFINITIONS !== 'undefined' && CLUB_DEFINITIONS.find(c => c.name === clubName || c.id === clubName || clubName.includes(c.name)))
        || allBigFive.find(c => c.name === clubName || c.id === clubName);
      if (fallbackMatched) {
        clubObj = fallbackMatched;
        clubId = fallbackMatched.id || '';
        clubName = fallbackMatched.name || clubName;
        emblemConf = fallbackMatched.emblem || (clubId ? CLUB_EMBLEM_MAP[clubId] : null);
      }
    }
  }

  const code = getClubShortCode(clubObj || clubId || clubName);
  if (emblemConf) {
    return {
      shape: emblemConf.shape || 'shield',
      primaryColor: emblemConf.primaryColor || '#1e3a8a',
      secondaryColor: emblemConf.secondaryColor || '#ffffff',
      accentColor: emblemConf.accentColor || '#f5c542',
      pattern: emblemConf.pattern || 'solid',
      motif: emblemConf.motif || 'star-1',
      banner: emblemConf.banner || 'band',
      code: emblemConf.code || code
    };
  }

  // competitions.js 等で定義されたクラブ（primaryColor / pattern / shortName あり）
  let src = clubObj;
  if ((!src || !src.primaryColor) && clubId) {
    const euroDef = typeof findEuropeanClubDefinitionById === 'function' ? findEuropeanClubDefinitionById(clubId) : null;
    const espD2Def = (!euroDef && typeof SPAIN_D2_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(SPAIN_D2_CLUBS_DEFINITIONS))
      ? SPAIN_D2_CLUBS_DEFINITIONS.find(c => c && c.id === clubId)
      : null;
    if (euroDef || espD2Def) {
      src = { ...(euroDef || espD2Def), ...(src || {}) };
      if (!src.primaryColor) src.primaryColor = (euroDef || espD2Def).primaryColor;
      if (!src.secondaryColor) src.secondaryColor = (euroDef || espD2Def).secondaryColor;
      if (!src.pattern) src.pattern = (euroDef || espD2Def).pattern;
      if (!src.shape) src.shape = (euroDef || espD2Def).shape;
      if (!src.shortName) src.shortName = (euroDef || espD2Def).shortName;
    }
  }
  const seedStr = clubName || clubId || code;
  const seed = seedStr.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  if (src && src.primaryColor) {
    const shapes = ['shield', 'crest', 'crown-shield', 'circle', 'hexagon', 'crest-tall', 'diamond'];
    const baseShape = src.shape || shapes[seed % shapes.length];
    const resolvedShape = (baseShape === 'shield' && seed % 3 === 1) ? 'crest'
      : (baseShape === 'shield' && seed % 5 === 0) ? 'crown-shield'
      : baseShape;
    const pow = Number(src.basePower) || 72;
    const autoMotif = pow >= 82 ? 'crown' : (pow >= 78 ? 'stars-3' : (seed % 2 === 0 ? 'laurel' : 'star-1'));
    return {
      shape: resolvedShape,
      primaryColor: src.primaryColor,
      secondaryColor: src.secondaryColor || '#ffffff',
      accentColor: src.accentColor || '#f5c542',
      pattern: src.pattern || 'stripes-vertical',
      motif: src.motif || autoMotif,
      banner: src.banner || 'band',
      code
    };
  }

  // フォールバック生成（未定義クラブ名等）
  const shapes = ['shield', 'crest', 'circle', 'hexagon', 'crest-tall', 'diamond'];
  const patterns = ['stripes-vertical', 'sash-diagonal', 'chevron', 'quarters', 'split-vertical', 'halves-horizontal'];
  const motifs = ['crown', 'stars-3', 'laurel', 'star-1'];
  const palettes = [
    { p: '#1e3a8a', s: '#ffffff', a: '#f5c542' },
    { p: '#b91c1c', s: '#ffffff', a: '#f5c542' },
    { p: '#047857', s: '#ffffff', a: '#f5c542' },
    { p: '#4c1d95', s: '#f3e8ff', a: '#f5c542' },
    { p: '#0f172a', s: '#38bdf8', a: '#ffffff' },
    { p: '#c2410c', s: '#ffffff', a: '#f5c542' },
    { p: '#0284c7', s: '#ffffff', a: '#f5c542' },
    { p: '#831843', s: '#fbcfe8', a: '#f5c542' }
  ];
  const pal = palettes[seed % palettes.length];
  return {
    shape: shapes[seed % shapes.length],
    primaryColor: pal.p,
    secondaryColor: pal.s,
    accentColor: pal.a,
    pattern: patterns[seed % patterns.length],
    motif: motifs[seed % motifs.length],
    banner: 'band',
    code
  };
}

/**
 * エンブレム設定オブジェクトからインラインSVGを直接生成する
 */
function getClubEmblemSvgFromConfig(conf, size = 24, extraClass = '') {
  if (!conf) return '';
  const shape = conf.shape || 'shield';
  const primaryColor = conf.primaryColor || '#1e3a8a';
  const secondaryColor = conf.secondaryColor || '#ffffff';
  const accentColor = conf.accentColor || '#f5c542';
  const pattern = conf.pattern || 'solid';
  const motif = conf.motif || 'star-1';
  const banner = conf.banner || 'band';
  const code = String(conf.code || 'LFC').toUpperCase().slice(0, 4);

  const uid = 'emb-' + (++emblemSvgUidCounter);
  const shapeSpec = buildEmblemShapeSpec(shape, accentColor);
  const patternElements = buildEmblemPatternSvg(pattern, primaryColor, secondaryColor, accentColor);
  const motifElements = buildEmblemMotifSvg(motif, accentColor, secondaryColor);
  const bannerBorderColor = accentColor || secondaryColor || '#ffffff';

  let bannerSvg = '';
  let textHtml = `<text x="50" y="51" font-family="'Barlow Condensed', 'Roboto Mono', 'Arial Black', sans-serif" font-weight="800" font-size="24" letter-spacing="1.2" text-anchor="middle" dominant-baseline="central" fill="#ffffff">${code}</text>`;
  if (banner === 'none') {
    bannerSvg = '';
    textHtml = '';
  } else if (banner === 'ribbon') {
    bannerSvg = `
      <polygon points="4,40 16,36 84,36 96,40 92,62 84,59 16,59 8,62" fill="rgba(12, 16, 22, 0.94)" stroke="${bannerBorderColor}" stroke-width="1.6" stroke-linejoin="round"/>
    `;
    textHtml = `<text x="50" y="48.5" font-family="'Barlow Condensed', 'Roboto Mono', 'Arial Black', sans-serif" font-weight="800" font-size="22" letter-spacing="1.2" text-anchor="middle" dominant-baseline="central" fill="#ffffff">${code}</text>`;
  } else if (banner === 'minimal') {
    bannerSvg = `
      <rect x="20" y="40" width="60" height="20" rx="3" fill="rgba(12, 16, 22, 0.86)" stroke="${bannerBorderColor}" stroke-width="1.4"/>
    `;
    textHtml = `<text x="50" y="50.5" font-family="'Barlow Condensed', 'Roboto Mono', 'Arial Black', sans-serif" font-weight="800" font-size="21" letter-spacing="1.1" text-anchor="middle" dominant-baseline="central" fill="#ffffff">${code}</text>`;
  } else {
    bannerSvg = shape === 'circle' || shape === 'laurel-circle' || shape === 'star-wreath'
      ? `
        <rect x="4" y="38" width="92" height="24" fill="rgba(12, 16, 22, 0.90)"/>
        <line x1="4" y1="38.8" x2="96" y2="38.8" stroke="${bannerBorderColor}" stroke-width="1.8"/>
        <line x1="4" y1="61.2" x2="96" y2="61.2" stroke="${bannerBorderColor}" stroke-width="1.8"/>
      `
      : `
        <rect x="6" y="38" width="88" height="24" fill="rgba(12, 16, 22, 0.90)"/>
        <line x1="6" y1="38.8" x2="94" y2="38.8" stroke="${bannerBorderColor}" stroke-width="1.8"/>
        <line x1="6" y1="61.2" x2="94" y2="61.2" stroke="${bannerBorderColor}" stroke-width="1.8"/>
      `;
  }

  return `
    <svg class="club-emblem ${extraClass}" width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:inline-block; vertical-align:middle; flex-shrink:0;">
      <defs>
        <clipPath id="${uid}">
          ${shapeSpec.clip}
        </clipPath>
      </defs>
      <g clip-path="url(#${uid})">
        <rect x="0" y="0" width="100" height="100" fill="${primaryColor}"/>
        ${patternElements}
        ${motifElements}
        ${bannerSvg}
      </g>
      ${shapeSpec.border}
      ${textHtml}
    </svg>
  `.trim();
}

/**
 * クラブエンブレム（バッジ）を動的インラインSVGとして生成する
 * 外部画像不要・高精細ベクター多層クレスト・全クラブ3文字コード統一
 * @param {Object|string} clubOrNameOrId クラブオブジェクト、ID、またはクラブ名
 * @param {number} size 表示ピクセルサイズ（width/height）
 * @param {string} extraClass 追加CSSクラス名
 * @returns {string} インラインSVGタグ文字列
 */
function getClubEmblemSvg(clubOrNameOrId, size = 24, extraClass = '') {
  if (!clubOrNameOrId) return '';
  const conf = resolveClubEmblemConfig(clubOrNameOrId);
  return getClubEmblemSvgFromConfig(conf, size, extraClass);
}

if (typeof window !== 'undefined') {
  window.EMBLEM_PARTS_CATALOG = EMBLEM_PARTS_CATALOG;
  window.CLUB_DESIGN_COLOR_PALETTE = CLUB_DESIGN_COLOR_PALETTE;
  window.resolveClubEmblemConfig = resolveClubEmblemConfig;
  window.getClubEmblemSvgFromConfig = getClubEmblemSvgFromConfig;
  window.getClubEmblemSvg = getClubEmblemSvg;
}

// チーム選択モーダル用：目標・実力別の排他的4区分定義
const CLUB_SELECT_CATEGORIES = {
  title_ucl: {
    key: 'title_ucl',
    label: '優勝・ECT圏',
    mobileLabel: '優勝・ECT',
    targetHint: '目標 1〜5位',
    badgeClass: 'cat-title-ucl'
  },
  euro_race: {
    key: 'euro_race',
    label: '欧州カップ狙い',
    mobileLabel: '欧州狙い',
    targetHint: '目標 6〜9位',
    badgeClass: 'cat-euro-race'
  },
  mid_table: {
    key: 'mid_table',
    label: '中位定着',
    mobileLabel: '中位定着',
    targetHint: '目標 10〜15位',
    badgeClass: 'cat-mid-table'
  },
  relegation: {
    key: 'relegation',
    label: '残留争い',
    mobileLabel: '残留争い',
    targetHint: '目標 16〜17位',
    badgeClass: 'cat-relegation'
  }
};

function getClubSelectCategory(clubDef) {
  if (!clubDef) return 'mid_table';
  if (clubDef.category && CLUB_SELECT_CATEGORIES[clubDef.category]) {
    return clubDef.category;
  }
  const rank = typeof clubDef.targetRank === 'number' ? clubDef.targetRank : 12;
  if (rank <= 5) return 'title_ucl';
  if (rank <= 9) return 'euro_race';
  if (rank <= 15) return 'mid_table';
  return 'relegation';
}

const CLUB_DEFINITIONS = [
  {
    id: 'manchester_b',
    emblem: CLUB_EMBLEM_MAP['manchester_b'],
    kit: CLUB_KIT_MAP['manchester_b'],
    name: 'マンチェスター B',
    category: 'title_ucl',
    tier: 'MEGA RICH',
    desc: '潤沢な資金と世界屈指の戦力を誇る強豪クラブ',
    basePower: 76,
    initialFunds: 298000, // £298.0M
    supporters: 42000,
    targetRank: 1,
    targetLabel: '1位（優勝）',
    defaultTactic: 'possession',
    defaultFormation: '4-1-2-3'
  },
  {
    id: 'manchester_r',
    emblem: CLUB_EMBLEM_MAP['manchester_r'],
    kit: CLUB_KIT_MAP['manchester_r'],
    name: 'マンチェスター R',
    category: 'title_ucl',
    tier: 'TRADITIONAL',
    desc: '世界的な人気と莫大な商業収入を持つ伝統の赤い名門',
    basePower: 74,
    initialFunds: 284000, // £284.0M
    supporters: 44000,
    targetRank: 3,
    targetLabel: '3位以内',
    defaultTactic: 'counter',
    defaultFormation: '4-2-3-1'
  },
  {
    id: 'liverpool_b',
    emblem: CLUB_EMBLEM_MAP['liverpool_b'],
    kit: CLUB_KIT_MAP['liverpool_b'],
    name: 'リヴァプール R',
    category: 'title_ucl',
    tier: 'CONTENDER',
    desc: '熱狂的なサポーターと激しいゲーゲンプレスを武器とする強豪',
    basePower: 75,
    initialFunds: 264000, // £264.0M
    supporters: 43000,
    targetRank: 2,
    targetLabel: '2位以内',
    defaultTactic: 'gegenpress',
    defaultFormation: '4-3-3'
  },
  {
    id: 'northlondon_a',
    emblem: CLUB_EMBLEM_MAP['northlondon_a'],
    kit: CLUB_KIT_MAP['northlondon_a'],
    name: 'ノースロンドン R',
    category: 'title_ucl',
    tier: 'CONTENDER',
    desc: '華麗なパスサッカーと若手育成に定評がある北ロンドンの雄',
    basePower: 75,
    initialFunds: 282000, // £282.0M
    supporters: 41000,
    targetRank: 1,
    targetLabel: '1位（優勝）',
    defaultTactic: 'possession',
    defaultFormation: '4-3-3'
  },
  {
    id: 'london_fc',
    emblem: CLUB_EMBLEM_MAP['london_fc'],
    kit: CLUB_KIT_MAP['london_fc'],
    name: 'ウエストロンドン B',
    category: 'title_ucl',
    tier: 'AMBITIOUS',
    desc: '積極的な大型補強で欧州王座奪還を狙う西ロンドンの強豪',
    basePower: 72,
    initialFunds: 239000, // £239.0M
    supporters: 36000,
    targetRank: 4,
    targetLabel: '4位以内',
    defaultTactic: 'possession',
    defaultFormation: '4-2-3-1'
  },
  {
    id: 'northlondon_w',
    emblem: CLUB_EMBLEM_MAP['northlondon_w'],
    kit: CLUB_KIT_MAP['northlondon_w'],
    name: 'ハーリンゲイ W',
    category: 'title_ucl',
    tier: 'BIG CLUB',
    desc: '最新鋭スタジアムと前線からの速攻を備える北ロンドンの白百合',
    basePower: 71,
    initialFunds: 204000, // £204.0M
    supporters: 38000,
    targetRank: 5,
    targetLabel: '5位以内',
    defaultTactic: 'gegenpress',
    defaultFormation: '4-2-3-1'
  },
  {
    id: 'newcastle_u',
    emblem: CLUB_EMBLEM_MAP['newcastle_u'],
    kit: CLUB_KIT_MAP['newcastle_u'],
    name: 'ニューカッスル K',
    category: 'euro_race',
    tier: 'RISING FORCE',
    desc: '新オーナー参入で急成長を遂げる北部の熱狂的クラブ',
    basePower: 70,
    initialFunds: 191000, // £191.0M
    supporters: 35000,
    targetRank: 6,
    targetLabel: '6位以内',
    defaultTactic: 'wingplay',
    defaultFormation: '4-3-3'
  },
  {
    id: 'aston_v',
    emblem: CLUB_EMBLEM_MAP['aston_v'],
    kit: CLUB_KIT_MAP['aston_v'],
    name: 'ミッドランズ C',
    category: 'euro_race',
    tier: 'CHALLENGER',
    desc: '智将のもとで欧州カップ戦出場を狙うバーミンガムの古豪',
    basePower: 69,
    initialFunds: 166000, // £166.0M
    supporters: 32000,
    targetRank: 6,
    targetLabel: '6位以内',
    defaultTactic: 'counter',
    defaultFormation: '4-4-2'
  },
  {
    id: 'brighton_g',
    emblem: CLUB_EMBLEM_MAP['brighton_g'],
    kit: CLUB_KIT_MAP['brighton_g'],
    name: 'ブライトン G',
    category: 'euro_race',
    tier: 'SMART SCOUT',
    desc: 'データ分析と独自スカウティングでビッグクラブに挑む新興勢力',
    basePower: 67,
    initialFunds: 148000, // £148.0M
    supporters: 26000,
    targetRank: 8,
    targetLabel: '8位以内',
    defaultTactic: 'possession',
    defaultFormation: '3-4-3'
  },
  {
    id: 'southlondon_p',
    emblem: CLUB_EMBLEM_MAP['southlondon_p'],
    kit: CLUB_KIT_MAP['southlondon_p'],
    name: 'サウスロンドン E',
    category: 'euro_race',
    tier: 'MID TABLE',
    desc: '抜群の身体能力を持つウイングと育成組織が光る南ロンドンの雄',
    basePower: 66,
    initialFunds: 142000, // £142.0M
    supporters: 24500,
    targetRank: 9,
    targetLabel: '9位以内',
    defaultTactic: 'wingplay',
    defaultFormation: '3-4-3'
  },
  {
    id: 'westlondon_c',
    emblem: CLUB_EMBLEM_MAP['westlondon_c'],
    kit: CLUB_KIT_MAP['westlondon_c'],
    name: 'テムズ W',
    category: 'mid_table',
    tier: 'MID TABLE',
    desc: 'テムズ川沿いの伝統スタジアムを本拠とする西ロンドンの古豪',
    basePower: 65,
    initialFunds: 131000, // £131.0M
    supporters: 23500,
    targetRank: 11,
    targetLabel: '11位以内',
    defaultTactic: 'wingplay',
    defaultFormation: '4-2-3-1'
  },
  {
    id: 'westlondon_b',
    emblem: CLUB_EMBLEM_MAP['westlondon_b'],
    kit: CLUB_KIT_MAP['westlondon_b'],
    name: 'ハウンズロー R',
    category: 'mid_table',
    tier: 'MONEYBALL',
    desc: '徹底した統計モデルとセットプレー戦術で1部に定着した知性派',
    basePower: 64,
    initialFunds: 127000, // £127.0M
    supporters: 21500,
    targetRank: 12,
    targetLabel: '12位以内',
    defaultTactic: 'gegenpress',
    defaultFormation: '3-5-2'
  },
  {
    id: 'merseyside_b',
    emblem: CLUB_EMBLEM_MAP['merseyside_b'],
    kit: CLUB_KIT_MAP['merseyside_b'],
    name: 'マージーサイド B',
    category: 'mid_table',
    tier: 'TRADITIONAL',
    desc: '長年1部リーグを守り続けるマージーサイドの誇り高き青き伝統',
    basePower: 64,
    initialFunds: 128000, // £128.0M
    supporters: 29000,
    targetRank: 13,
    targetLabel: '13位以内',
    defaultTactic: 'parkthebus',
    defaultFormation: '4-4-2'
  },
  {
    id: 'southcoast_c',
    emblem: CLUB_EMBLEM_MAP['southcoast_c'],
    kit: CLUB_KIT_MAP['southcoast_c'],
    name: 'ボーンマス C',
    category: 'mid_table',
    tier: 'CHALLENGER',
    desc: '南部のリゾート都市を拠点にアグレッシブなサッカーを展開',
    basePower: 63,
    initialFunds: 122000, // £122.0M
    supporters: 20000,
    targetRank: 14,
    targetLabel: '14位以内',
    defaultTactic: 'gegenpress',
    defaultFormation: '4-3-1-2'
  },
  {
    id: 'nottingham_r',
    emblem: CLUB_EMBLEM_MAP['nottingham_r'],
    kit: CLUB_KIT_MAP['nottingham_r'],
    name: 'ノッティンガム R',
    category: 'mid_table',
    tier: 'HISTORIC',
    desc: 'かつて欧州連覇を成し遂げた歴史を持つ伝統のフォレスト',
    basePower: 63,
    initialFunds: 121000, // £121.0M
    supporters: 25500,
    targetRank: 15,
    targetLabel: '15位以内',
    defaultTactic: 'counter',
    defaultFormation: '5-3-2'
  },
  {
    id: 'leeds_u',
    emblem: CLUB_EMBLEM_MAP['leeds_u'],
    kit: CLUB_KIT_MAP['leeds_u'],
    name: 'リーズ W',
    category: 'mid_table',
    tier: 'TRADITIONAL',
    desc: '熱狂的なサポーターと運動量豊富なサッカーで1部へ定着した北部の名門',
    basePower: 62,
    initialFunds: 118000, // £118.0M
    supporters: 28000,
    targetRank: 15,
    targetLabel: '15位以内',
    defaultTactic: 'gegenpress',
    defaultFormation: '4-2-3-1'
  },
  {
    id: 'sunderland_a',
    emblem: CLUB_EMBLEM_MAP['sunderland_a'],
    kit: CLUB_KIT_MAP['sunderland_a'],
    name: 'サンダーランド R',
    category: 'relegation',
    tier: 'HISTORIC',
    desc: '巨大なスタジアムと熱い地元の声援を背に1部で戦う北東部の古豪',
    basePower: 61,
    initialFunds: 108000, // £108.0M
    supporters: 27500,
    targetRank: 17,
    targetLabel: '17位以内（残留）',
    defaultTactic: 'counter',
    defaultFormation: '4-4-2'
  },
  {
    id: 'ipswich_t',
    emblem: CLUB_EMBLEM_MAP['ipswich_t'],
    kit: CLUB_KIT_MAP['ipswich_t'],
    name: 'イプスウィッチ B',
    category: 'relegation',
    tier: 'PROMOTED',
    desc: '組織力と攻撃的なスタイルで1部残留に挑む東部の昇格組',
    basePower: 60,
    initialFunds: 99000, // £99.0M
    supporters: 22000,
    targetRank: 17,
    targetLabel: '17位以内（残留）',
    defaultTactic: 'possession',
    defaultFormation: '4-2-3-1'
  },
  {
    id: 'coventry_c',
    emblem: CLUB_EMBLEM_MAP['coventry_c'],
    kit: CLUB_KIT_MAP['coventry_c'],
    name: 'コヴェントリー S',
    category: 'relegation',
    tier: 'PROMOTED',
    desc: '粘り強い戦いで2部から這い上がり1部の舞台へ戻ってきた中部の古豪',
    basePower: 59,
    initialFunds: 95000, // £95.0M
    supporters: 21000,
    targetRank: 17,
    targetLabel: '17位以内（残留）',
    defaultTactic: 'counter',
    defaultFormation: '3-5-2'
  },
  {
    id: 'hull_c',
    emblem: CLUB_EMBLEM_MAP['hull_c'],
    kit: CLUB_KIT_MAP['hull_c'],
    name: 'ハル Y',
    category: 'relegation',
    tier: 'PROMOTED',
    desc: '堅実な守備とカウンターを武器に大舞台での生き残りを懸ける挑戦者',
    basePower: 59,
    initialFunds: 94000, // £94.0M
    supporters: 19500,
    targetRank: 17,
    targetLabel: '17位以内（残留）',
    defaultTactic: 'parkthebus',
    defaultFormation: '5-3-2'
  }
];

// 他国（スペイン、ドイツ、イタリア、フランス）の主要メガクラブ（欧州強豪データとして内部保持）
const EUROPEAN_MEGA_CLUBS = [
  { id: 'madrid',
    emblem: CLUB_EMBLEM_MAP['madrid'], kit: CLUB_KIT_MAP['madrid'], name: 'マドリード W', country: 'スペイン', basePower: 75, budget: 120000 },
  { id: 'barcelona',
    emblem: CLUB_EMBLEM_MAP['barcelona'], kit: CLUB_KIT_MAP['barcelona'], name: 'バルセロナ G', country: 'スペイン', basePower: 73, budget: 95000 },
  { id: 'munich',
    emblem: CLUB_EMBLEM_MAP['munich'], kit: CLUB_KIT_MAP['munich'], name: 'ミュンヘン R', country: 'ドイツ', basePower: 74, budget: 105000 },
  { id: 'milano',
    emblem: CLUB_EMBLEM_MAP['milano'], kit: CLUB_KIT_MAP['milano'], name: 'ミラノ R', country: 'イタリア', basePower: 71, budget: 82000 },
  { id: 'torino',
    emblem: CLUB_EMBLEM_MAP['torino'], kit: CLUB_KIT_MAP['torino'], name: 'ピエモンテ W', country: 'イタリア', basePower: 71, budget: 85000 },
  { id: 'paris',
    emblem: CLUB_EMBLEM_MAP['paris'], kit: CLUB_KIT_MAP['paris'], name: 'パリ B', country: 'フランス', basePower: 73, budget: 115000 }
];

// 12ポジション定義とカテゴリ分類
const ALL_POSITIONS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'LM', 'RM', 'AM', 'LW', 'RW', 'CF'];

const POS_DISPLAY_ORDER = {
  GK: 1,
  CB: 2,
  LB: 3,
  LWB: 3,
  RB: 4,
  RWB: 4,
  DM: 5,
  CM: 6,
  LM: 7,
  RM: 8,
  AM: 9,
  LW: 10,
  RW: 11,
  CF: 12
};

const POS_ROLE_GROUP = {
  GK: 'GK',
  CB: 'DF',
  LB: 'DF',
  RB: 'DF',
  LWB: 'DF',
  RWB: 'DF',
  DM: 'MF',
  CM: 'MF',
  LM: 'MF',
  RM: 'MF',
  AM: 'MF',
  LW: 'FW',
  RW: 'FW',
  CF: 'FW',
  ST: 'FW',
  WG: 'FW'
};

// 全8種類のフォーメーション定義（ピッチ座標 x: 0〜100%, y: 0〜100% ※上が相手ゴール方向）
const FORMATIONS = {
  '4-3-3': {
    name: '4-3-3',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'LB', label: 'LB', x: 16, y: 66 },
      { slotIndex: 2, pos: 'CB', label: 'LCB', x: 33, y: 76 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 67, y: 76 },
      { slotIndex: 4, pos: 'RB', label: 'RB', x: 84, y: 66 },
      { slotIndex: 5, pos: 'DM', label: 'DM', x: 50, y: 54 },
      { slotIndex: 6, pos: 'CM', label: 'LCM', x: 24, y: 41 },
      { slotIndex: 7, pos: 'CM', label: 'RCM', x: 76, y: 41 },
      { slotIndex: 8, pos: 'LW', label: 'LW', x: 17, y: 23 },
      { slotIndex: 9, pos: 'CF', label: 'CF', x: 50, y: 13 },
      { slotIndex: 10, pos: 'RW', label: 'RW', x: 83, y: 23 }
    ]
  },
  '4-2-3-1': {
    name: '4-2-3-1',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'LB', label: 'LB', x: 16, y: 66 },
      { slotIndex: 2, pos: 'CB', label: 'LCB', x: 33, y: 76 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 67, y: 76 },
      { slotIndex: 4, pos: 'RB', label: 'RB', x: 84, y: 66 },
      { slotIndex: 5, pos: 'DM', label: 'LDM', x: 33, y: 54 },
      { slotIndex: 6, pos: 'DM', label: 'RDM', x: 67, y: 54 },
      { slotIndex: 7, pos: 'LM', label: 'LM', x: 16, y: 34 },
      { slotIndex: 8, pos: 'AM', label: 'AM', x: 50, y: 38 },
      { slotIndex: 9, pos: 'RM', label: 'RM', x: 84, y: 34 },
      { slotIndex: 10, pos: 'CF', label: 'CF', x: 50, y: 14 }
    ]
  },
  '4-4-2': {
    name: '4-4-2',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'LB', label: 'LB', x: 16, y: 66 },
      { slotIndex: 2, pos: 'CB', label: 'LCB', x: 33, y: 76 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 67, y: 76 },
      { slotIndex: 4, pos: 'RB', label: 'RB', x: 84, y: 66 },
      { slotIndex: 5, pos: 'LM', label: 'LM', x: 16, y: 40 },
      { slotIndex: 6, pos: 'CM', label: 'LCM', x: 33, y: 50 },
      { slotIndex: 7, pos: 'CM', label: 'RCM', x: 67, y: 50 },
      { slotIndex: 8, pos: 'RM', label: 'RM', x: 84, y: 40 },
      { slotIndex: 9, pos: 'CF', label: 'LCF', x: 33, y: 16 },
      { slotIndex: 10, pos: 'CF', label: 'RCF', x: 67, y: 16 }
    ]
  },
  '3-5-2': {
    name: '3-5-2',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'CB', label: 'LCB', x: 17, y: 72 },
      { slotIndex: 2, pos: 'CB', label: 'CB', x: 50, y: 77 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 83, y: 72 },
      { slotIndex: 4, pos: 'DM', label: 'DM', x: 50, y: 56 },
      { slotIndex: 5, pos: 'LM', label: 'LM', x: 16, y: 44 },
      { slotIndex: 6, pos: 'CM', label: 'LCM', x: 33, y: 34 },
      { slotIndex: 7, pos: 'CM', label: 'RCM', x: 67, y: 34 },
      { slotIndex: 8, pos: 'RM', label: 'RM', x: 84, y: 44 },
      { slotIndex: 9, pos: 'CF', label: 'LCF', x: 33, y: 15 },
      { slotIndex: 10, pos: 'CF', label: 'RCF', x: 67, y: 15 }
    ]
  },
  '3-4-3': {
    name: '3-4-3',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'CB', label: 'LCB', x: 17, y: 72 },
      { slotIndex: 2, pos: 'CB', label: 'CB', x: 50, y: 77 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 83, y: 72 },
      { slotIndex: 4, pos: 'LM', label: 'LM', x: 16, y: 44 },
      { slotIndex: 5, pos: 'CM', label: 'LCM', x: 33, y: 54 },
      { slotIndex: 6, pos: 'CM', label: 'RCM', x: 67, y: 54 },
      { slotIndex: 7, pos: 'RM', label: 'RM', x: 84, y: 44 },
      { slotIndex: 8, pos: 'LW', label: 'LW', x: 17, y: 23 },
      { slotIndex: 9, pos: 'CF', label: 'CF', x: 50, y: 13 },
      { slotIndex: 10, pos: 'RW', label: 'RW', x: 83, y: 23 }
    ]
  },
  '5-3-2': {
    name: '5-3-2',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'LWB', label: 'LWB', x: 16, y: 58 },
      { slotIndex: 2, pos: 'CB', label: 'LCB', x: 17, y: 72 },
      { slotIndex: 3, pos: 'CB', label: 'CB', x: 50, y: 77 },
      { slotIndex: 4, pos: 'CB', label: 'RCB', x: 83, y: 72 },
      { slotIndex: 5, pos: 'RWB', label: 'RWB', x: 84, y: 58 },
      { slotIndex: 6, pos: 'CM', label: 'LCM', x: 17, y: 38 },
      { slotIndex: 7, pos: 'CM', label: 'CM', x: 50, y: 45 },
      { slotIndex: 8, pos: 'CM', label: 'RCM', x: 83, y: 38 },
      { slotIndex: 9, pos: 'CF', label: 'LCF', x: 33, y: 16 },
      { slotIndex: 10, pos: 'CF', label: 'RCF', x: 67, y: 16 }
    ]
  },
  '4-1-2-3': {
    name: '4-1-2-3',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'LB', label: 'LB', x: 16, y: 66 },
      { slotIndex: 2, pos: 'CB', label: 'LCB', x: 33, y: 76 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 67, y: 76 },
      { slotIndex: 4, pos: 'RB', label: 'RB', x: 84, y: 66 },
      { slotIndex: 5, pos: 'DM', label: 'DM', x: 50, y: 55 },
      { slotIndex: 6, pos: 'AM', label: 'LAM', x: 31, y: 40 },
      { slotIndex: 7, pos: 'AM', label: 'RAM', x: 69, y: 40 },
      { slotIndex: 8, pos: 'LW', label: 'LW', x: 17, y: 23 },
      { slotIndex: 9, pos: 'CF', label: 'CF', x: 50, y: 13 },
      { slotIndex: 10, pos: 'RW', label: 'RW', x: 83, y: 23 }
    ]
  },
  '4-3-1-2': {
    name: '4-3-1-2',
    slots: [
      { slotIndex: 0, pos: 'GK', label: 'GK', x: 50, y: 89 },
      { slotIndex: 1, pos: 'LB', label: 'LB', x: 16, y: 66 },
      { slotIndex: 2, pos: 'CB', label: 'LCB', x: 33, y: 76 },
      { slotIndex: 3, pos: 'CB', label: 'RCB', x: 67, y: 76 },
      { slotIndex: 4, pos: 'RB', label: 'RB', x: 84, y: 66 },
      { slotIndex: 5, pos: 'CM', label: 'LCM', x: 17, y: 46 },
      { slotIndex: 6, pos: 'DM', label: 'DM', x: 50, y: 56 },
      { slotIndex: 7, pos: 'CM', label: 'RCM', x: 83, y: 46 },
      { slotIndex: 8, pos: 'AM', label: 'AM', x: 50, y: 33 },
      { slotIndex: 9, pos: 'CF', label: 'LCF', x: 33, y: 15 },
      { slotIndex: 10, pos: 'CF', label: 'RCF', x: 67, y: 15 }
    ]
  }
};

// スタメン11枠の基準ポジション数（4-3-3ベース）
const REQUIRED_STARTERS = {
  GK: 1,
  CB: 2,
  LB: 1,
  RB: 1,
  DM: 1,
  CM: 2,
  LM: 0,
  RM: 0,
  AM: 0,
  LW: 1,
  RW: 1,
  CF: 1
};

// 1チームの初期27名構成（ENG-D1標準：スタメン11名＋控え16名、うちU-21若手6名）
const SQUAD_COMPOSITION = [
  { pos: 'GK', total: 3, starters: 1 },  // GK 3名 (スタメン1, 控え2)
  { pos: 'CB', total: 5, starters: 2 },  // CB 5名 (スタメン2, 控え3)
  { pos: 'LB', total: 2, starters: 1 },  // LB 2名 (スタメン1, 控え1)
  { pos: 'RB', total: 2, starters: 1 },  // RB 2名 (スタメン1, 控え1)
  { pos: 'DM', total: 2, starters: 1 },  // DM 2名 (スタメン1, 控え1)
  { pos: 'CM', total: 4, starters: 2 },  // CM 4名 (スタメン2, 控え2)
  { pos: 'LM', total: 1, starters: 0 },  // LM 1名 (控え1)
  { pos: 'RM', total: 1, starters: 0 },  // RM 1名 (控え1)
  { pos: 'AM', total: 2, starters: 0 },  // AM 2名 (控え2)
  { pos: 'LW', total: 1, starters: 1 },  // LW 1名 (スタメン1)
  { pos: 'RW', total: 1, starters: 1 },  // RW 1名 (スタメン1)
  { pos: 'CF', total: 3, starters: 1 }   // CF 3名 (スタメン1, 控え2)
];

// ディビジョン別・欧州クラブ別の初期スカッド人数定義（案1：現実準拠）
const SQUAD_TARGET_SIZE_BY_DIVISION = {
  d1: 27,
  d2: 25,
  d3: 23,
  d4: 23,
  euro_major: 25,
  euro_other: 23
};

// 所属選手の上限枠（実質無制限の最大50名、常設ユースチーム最大10名）
const MAX_SQUAD_SIZE = 50;
const MAX_YOUTH_SQUAD_SIZE = 20;

// プレミア順位賞金テーブル（全20位、単位：£1K -> 1位 £42.0M 〜 20位 £5.0M）
const PRIZE_MONEY_TABLE = [
  42000, 38000, 34000, 30000, 27000,
  24000, 21500, 19000, 17000, 15000,
  13500, 12000, 10500, 9200, 8000,
  7000, 6200, 5800, 5400, 5000
];

// セカンドディビジョン（ENG-D2）順位賞金テーブル（全24位、単位：£1K -> 1位 £14.0M 〜 24位 £1.5M）
const PRIZE_MONEY_TABLE_D2 = [
  14000, 12000, 10500, 8500, 7500, 6800,
  6200, 5600, 5100, 4700, 4300, 4000,
  3700, 3400, 3100, 2900, 2700, 2500,
  2300, 2100, 1900, 1800, 1650, 1500
];

// サードディビジョン（ENG-D3）順位賞金テーブル（全24位、単位：£1K -> 1位 £4.5M 〜 24位 £0.5M）
const PRIZE_MONEY_TABLE_D3 = [
  4500, 4000, 3600, 3100, 2800, 2550,
  2300, 2100, 1950, 1800, 1650, 1500,
  1400, 1300, 1200, 1100, 1000, 920,
  840, 760, 680, 620, 560, 500
];

// フォースディビジョン（ENG-D4）順位賞金テーブル（全24位、単位：£1K -> 1位 £2.0M 〜 24位 £0.25M）
const PRIZE_MONEY_TABLE_D4 = [
  2000, 1800, 1650, 1500, 1320, 1200,
  1100, 1000, 920, 850, 780, 720,
  660, 600, 550, 500, 460, 420,
  380, 350, 320, 290, 270, 250
];

// イングランド4部ディビジョン定義メタデータ
const DIVISION_META = {
  d1: {
    key: 'd1',
    code: 'ENG-D1',
    name: 'イングランド・ファーストディビジョン',
    shortLabel: 'ファースト',
    clubsCount: 20,
    totalWeeks: 38,
    promoteCount: 0,
    autoPromoteCount: 0,
    playoffTeamsCount: 0,
    playoffStartRank: 0,
    playoffEndRank: 0,
    relegateCount: 3,
    compKey: null,
    gateUnit: 0.085,
    awayTvFee: 1600,
    centralTvShare: 18000,
    baseOperatingCost: 12000,
    playerOpCostMult: 1.0,
    sponsorScaleMult: 1.0,
    baseTurnout: 0.85,
    minSupporters: 5000,
    maxCpuSupporters: 65000,
    defaultSupporters: 26000,
    minLeaguePrize: 5000,
    ticketFairKey: 'd1FairPrice'
  },
  d2: {
    key: 'd2',
    code: 'ENG-D2',
    name: 'イングランド・セカンドディビジョン',
    shortLabel: 'セカンド',
    clubsCount: 24,
    totalWeeks: 46,
    promoteCount: 3,
    autoPromoteCount: 2,
    playoffTeamsCount: 6,
    playoffStartRank: 3,
    playoffEndRank: 8,
    relegateCount: 3,
    compKey: 'championship',
    gateUnit: 0.055,
    awayTvFee: 450,
    centralTvShare: 2000,
    baseOperatingCost: 4000,
    playerOpCostMult: 0.55,
    sponsorScaleMult: 0.78,
    baseTurnout: 0.78,
    minSupporters: 5000,
    maxCpuSupporters: 24000,
    defaultSupporters: 14000,
    minLeaguePrize: 1500,
    ticketFairKey: 'd2FairPrice'
  },
  d3: {
    key: 'd3',
    code: 'ENG-D3',
    name: 'イングランド・サードディビジョン',
    shortLabel: 'サード',
    clubsCount: 24,
    totalWeeks: 46,
    promoteCount: 3,
    autoPromoteCount: 2,
    playoffTeamsCount: 4,
    playoffStartRank: 3,
    playoffEndRank: 6,
    relegateCount: 4,
    compKey: 'leagueOne',
    gateUnit: 0.036,
    awayTvFee: 160,
    centralTvShare: 700,
    baseOperatingCost: 1500,
    playerOpCostMult: 0.30,
    sponsorScaleMult: 0.45,
    baseTurnout: 0.68,
    minSupporters: 2000,
    maxCpuSupporters: 13000,
    defaultSupporters: 7000,
    minLeaguePrize: 500,
    ticketFairKey: 'd2FairPrice',
    ticketPriceMult: 0.72
  },
  d4: {
    key: 'd4',
    code: 'ENG-D4',
    name: 'イングランド・フォースディビジョン',
    shortLabel: 'フォース',
    clubsCount: 24,
    totalWeeks: 46,
    promoteCount: 4,
    autoPromoteCount: 3,
    playoffTeamsCount: 4,
    playoffStartRank: 4,
    playoffEndRank: 7,
    relegateCount: 0,
    compKey: 'leagueTwo',
    gateUnit: 0.025,
    awayTvFee: 70,
    centralTvShare: 300,
    baseOperatingCost: 650,
    playerOpCostMult: 0.16,
    sponsorScaleMult: 0.25,
    baseTurnout: 0.58,
    minSupporters: 1200,
    maxCpuSupporters: 7500,
    defaultSupporters: 3500,
    minLeaguePrize: 250,
    ticketFairKey: 'd2FairPrice',
    ticketPriceMult: 0.55
  }
};

function normalizeDivisionKey(divOrCode) {
  const s = String(divOrCode || '').toLowerCase();
  if (s === 'd4' || s === 'eng-d4' || s === 'leaguetwo') return 'd4';
  if (s === 'd3' || s === 'eng-d3' || s === 'leagueone') return 'd3';
  if (s === 'd2' || s === 'eng-d2' || s === 'championship') return 'd2';
  return 'd1';
}

function getDivisionMeta(divOrCode, countryCode = null) {
  const key = normalizeDivisionKey(divOrCode);
  const base = DIVISION_META[key] || DIVISION_META.d1;
  const cc = String(countryCode || (typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG')).toUpperCase();
  if (cc !== 'ENG' && typeof COUNTRY_LEAGUE_CONFIGS !== 'undefined' && COUNTRY_LEAGUE_CONFIGS[cc]) {
    const cfg = COUNTRY_LEAGUE_CONFIGS[cc];
    const dm = cfg.divisionMeta && cfg.divisionMeta[key];
    if (dm) {
      const isBottomDiv = key === cfg.divisions[cfg.divisions.length - 1];
      const hasRelPo = Boolean(cfg.relegationPlayoff);
      return {
        ...base,
        code: dm.code,
        name: dm.name,
        shortName: dm.code,
        clubCount: dm.clubs,
        totalRounds: dm.rounds,
        relegationPlayoff: hasRelPo,
        relegationPlayoffRank: (hasRelPo && key === 'd1') ? (dm.clubs - 2) : null,
        relegateCount: isBottomDiv ? 0 : (hasRelPo ? 2 : (base.relegateCount ?? 3)),
        autoPromoteCount: key === 'd2' ? 2 : base.autoPromoteCount,
        playoffTeamsCount: key === 'd2' ? (hasRelPo ? 1 : 4) : base.playoffTeamsCount,
        playoffEndRank: key === 'd2' ? (hasRelPo ? 3 : 6) : base.playoffEndRank
      };
    }
  }
  return base;
}

// 6つの成長曲線（growthCurve）再定義マスタ
const GROWTH_CURVES = [
  { id: 'early_fade',     label: '早熟・急落型', peakAge: 23, riseSlope: 2.3, fallSlope: 1.9 },
  { id: 'early_long',     label: '早熟・持続型', peakAge: 24, riseSlope: 2.0, fallSlope: 0.9 },
  { id: 'standard',       label: '標準型',       peakAge: 27, riseSlope: 1.5, fallSlope: 1.1 },
  { id: 'steady_iron',    label: '持続・鉄人型', peakAge: 28, riseSlope: 1.3, fallSlope: 0.65 },
  { id: 'late_bloom',     label: '晩成型',       peakAge: 29, riseSlope: 1.1, fallSlope: 0.75 },
  { id: 'fragile_genius', label: 'ガラスの天才', peakAge: 25, riseSlope: 2.1, fallSlope: 1.5 }
];

const LEGACY_GROWTH_CURVE_MAP = {
  early: 'early_fade',
  normal: 'standard',
  standard: 'standard',
  late: 'late_bloom',
  fragile: 'fragile_genius'
};

// 5大チーム戦術スタイル定義
const TACTICS_DEFINITIONS = {
  possession: {
    name: 'ポゼッション（ショートパス主導）',
    badge: 'POSSESSION',
    aim: 'ボール支配率を高めてじっくり相手を崩す。',
    effect: '中盤の配球力と技術が高いほど主導権を握りやすく、安定した試合運びで格下相手の取りこぼしを防ぐ。',
    desc: '【ポゼッション（Possession / ショートパス主導）】狙い：ボール支配率を高めてじっくり相手を崩す。 ／ 特徴：中盤の配球力と技術が高いほど主導権を握りやすく、安定した試合運びで格下相手の取りこぼしを防ぐ。'
  },
  gegenpress: {
    name: 'ゲーゲンプレス（前線奪取速攻）',
    badge: 'GEGENPRESS',
    aim: '敵陣深くから激しく奪い、敵ゴール前で一気に仕留める。',
    effect: '前線からの連動プレスで多くの決定機を創出するが、終盤の消耗が激しく、試合終盤の失点や負傷リスクが高まる。',
    desc: '【ゲーゲンプレス（Gegenpress / 前線奪取速攻）】狙い：敵陣深くから激しく奪い、敵ゴール前で一気に仕留める。 ／ 特徴：前線からの連動プレスで多くの決定機を創出するが、終盤の消耗が激しく、試合終盤の失点や負傷リスクが高まる。'
  },
  counter: {
    name: 'カウンター（堅守ロング速攻）',
    badge: 'COUNTER',
    aim: '自陣に引き込んで守り、奪ったら前線の快足FWへ一撃ロングボール。',
    effect: '俊足を誇るアタッカーが輝く堅守速攻。強豪相手にも一撃で勝機を見出せ、90分を通じた体力消耗も抑えられる。',
    desc: '【カウンター（Counter / 堅守ロング速攻）】狙い：自陣に引き込んで守り、奪ったら前線の快足FWへ一撃ロングボール。 ／ 特徴：俊足を誇るアタッカーが輝く堅守速攻。強豪相手にも一撃で勝機を見出せ、90分を通じた体力消耗も抑えられる。'
  },
  wingplay: {
    name: 'ワイドアタック（両翼突破）',
    badge: 'WING PLAY',
    aim: '両翼（WG/SB/WB）の突破とクロスで中央密集を外から崩す。',
    effect: 'ウイングとサイドバックの突破力・クロス精度が鍵を握り、中央を固める相手の守備ブロックを外からこじ開ける。',
    desc: '【ワイドアタック（Wing Play / 両翼突破）】狙い：両翼（WG/SB/WB）の突破とクロスで中央密集を外から崩す。 ／ 特徴：ウイングとサイドバックの突破力・クロス精度が鍵を握り、中央を固める相手の守備ブロックを外からこじ開ける。'
  },
  parkthebus: {
    name: 'ウルトラディフェンス（徹底堅守）',
    badge: 'PARK THE BUS',
    aim: '11人全員が自陣バイタルエリアを埋めてゴール前に鍵をかける。',
    effect: 'ゴール前に強固な守備ブロックを築いて失点を極限まで抑えるが、攻撃の手数は大きく制限される。リード死守や強豪相手の勝点1狙いに有効。',
    desc: '【ウルトラディフェンス（Park the Bus / 徹底堅守）】狙い：11人全員が自陣バイタルエリアを埋めてゴール前に鍵をかける。 ／ 特徴：ゴール前に強固な守備ブロックを築いて失点を極限まで抑えるが、攻撃の手数は大きく制限される。リード死守や強豪相手の勝点1狙いに有効。'
  }
};

/**
 * 旧セーブデータ等の戦術キー（highpress 等）を5大戦術キーへ正規化するヘルパー
 */
function normalizeTacticKey(tacticKey) {
  if (tacticKey === 'highpress') return 'gegenpress';
  if (tacticKey && TACTICS_DEFINITIONS[tacticKey]) return tacticKey;
  return 'possession';
}

// 国籍別・架空欧州選手名データ辞書（各First Name 25種以上、Last Name 35種以上）
const NATIONALITY_NAME_DATABASE = {
  England: {
    firstNames: [
      'Jack', 'Oliver', 'Harry', 'George', 'Noah', 'Charlie', 'Jacob', 'Alfie', 'Freddie', 'Oscar',
      'Leo', 'Arthur', 'Thomas', 'Henry', 'William', 'Edward', 'Archie', 'Joshua', 'Mason', 'Lucas',
      'Liam', 'Callum', 'James', 'Ethan', 'Dylan', 'Samuel', 'Daniel', 'Luke'
    ],
    lastNames: [
      'Bennett', 'Cooper', 'Harrison', 'Turner', 'Palmer', 'Morgan', 'Hughes', 'Edwards', 'Foster', 'Fletcher',
      'Carter', 'Hayes', 'Brooks', 'Jenkins', 'Collins', 'Reynolds', 'Butler', 'Shaw', 'Marshall', 'Barnes',
      'Russell', 'Powell', 'Bryant', 'Crawford', 'Griffin', 'Wallace', 'Dixon', 'Cole', 'Barrett', 'Henderson',
      'Pearson', 'Spencer', 'Hopkins', 'Chapman', 'Mason', 'Ellis', 'Richards'
    ]
  },
  France: {
    firstNames: [
      'Mathis', 'Lucas', 'Theo', 'Hugo', 'Maxime', 'Arthur', 'Louis', 'Gabriel', 'Jules', 'Raphael',
      'Antoine', 'Leo', 'Alexandre', 'Thomas', 'Paul', 'Enzo', 'Clement', 'Nathan', 'Valentin', 'Simon',
      'Bastien', 'Julien', 'Adrien', 'Florian', 'Romain', 'Alexis', 'Pierre'
    ],
    lastNames: [
      'Dubois', 'Leroy', 'Moreau', 'Laurent', 'Lefebvre', 'Roux', 'Fournier', 'Girard', 'Bonnet', 'Mercier',
      'Blanc', 'Guerin', 'Boyer', 'Garnier', 'Chevalier', 'Francois', 'Legrand', 'Gauthier', 'Perrin', 'Robin',
      'Clement', 'Morin', 'Nicolas', 'Roussel', 'Mathieu', 'Marchand', 'Duval', 'Denis', 'Fabre', 'Masson',
      'Charpentier', 'Colin', 'Renard', 'Brunet', 'Picard', 'Vidal', 'Gaillard'
    ]
  },
  Spain: {
    firstNames: [
      'Alejandro', 'Mateo', 'Lucas', 'Daniel', 'Pablo', 'Alvaro', 'Adrian', 'David', 'Diego', 'Javier',
      'Mario', 'Marcos', 'Manuel', 'Sergio', 'Carlos', 'Hugo', 'Gonzalo', 'Martin', 'Jorge', 'Nicolas',
      'Ivan', 'Ruben', 'Miguel', 'Raul', 'Hector', 'Fernando', 'Rodrigo'
    ],
    lastNames: [
      'Vega', 'Navarro', 'Serrano', 'Romero', 'Torres', 'Ramirez', 'Flores', 'Benitez', 'Aguilar', 'Medina',
      'Castro', 'Vargas', 'Herrera', 'Guzman', 'Mendez', 'Ortiz', 'Morales', 'Delgado', 'Pena', 'Cabrera',
      'Rios', 'Santana', 'Cordero', 'Rivas', 'Gallego', 'Pacheco', 'Valenzuela', 'Miranda', 'Carrillo', 'Soler',
      'Marquez', 'Duran', 'Cano', 'Garrido', 'Blanco', 'Cortez', 'Campos'
    ]
  },
  Germany: {
    firstNames: [
      'Lukas', 'Leon', 'Luca', 'Finn', 'Jonas', 'Felix', 'Noah', 'Elias', 'Paul', 'Maximilian',
      'Ben', 'Niklas', 'Tim', 'Julian', 'Jan', 'David', 'Philipp', 'Moritz', 'Simon', 'Florian',
      'Erik', 'Alexander', 'Fabian', 'Sebastian', 'Tobias', 'Nico', 'Marcel'
    ],
    lastNames: [
      'Richter', 'Becker', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Klein', 'Wolf', 'Schröder', 'Neumann',
      'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Schmitz',
      'Krause', 'Meier', 'Lehmann', 'Schmid', 'Köhler', 'Herrmann', 'Walter', 'König', 'Mayer', 'Huber',
      'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Vogel', 'Frank'
    ]
  },
  Italy: {
    firstNames: [
      'Alessandro', 'Lorenzo', 'Mattia', 'Leonardo', 'Gabriele', 'Riccardo', 'Matteo', 'Tommaso', 'Edoardo', 'Federico',
      'Marco', 'Andrea', 'Simone', 'Luca', 'Christian', 'Davide', 'Pietro', 'Filippo', 'Samuele', 'Alessio',
      'Giovanni', 'Nicolo', 'Jacopo', 'Manuel', 'Daniele', 'Michele', 'Gianluca'
    ],
    lastNames: [
      'Ferri', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'De Luca', 'Moretti',
      'Conti', 'Costa', 'Giordano', 'Mancini', 'Rizzo', 'Lombardi', 'Barbieri', 'Fontana', 'Santoro', 'Mariani',
      'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale',
      'Serra', 'Coppola', 'De Angelis', 'Palumbo', 'Marchetti', 'Fabbri', 'Riva'
    ]
  },
  Netherlands: {
    firstNames: [
      'Daan', 'Sem', 'Milan', 'Levi', 'Lucas', 'Luuk', 'Finn', 'Jesse', 'Bram', 'Lars',
      'Liam', 'Thomas', 'Ruben', 'Julian', 'Thijs', 'Tim', 'Stijn', 'Mees', 'Mats', 'Sam',
      'Max', 'Sven', 'Jasper', 'Niels', 'Jelle', 'Koen', 'Floris'
    ],
    lastNames: [
      'Jansen', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos',
      'Hendriks', 'van Leeuwen', 'Dekker', 'Brouwer', 'de Wit', 'Dijkstra', 'Smits', 'de Graaf', 'van der Meer', 'Hoekstra',
      'Maas', 'Verhoeven', 'Willems', 'van Beek', 'Hermans', 'Martens', 'Schouten', 'Huisman', 'Sanders', 'Blom',
      'Prins', 'van Loon', 'Post', 'Koster', 'van Vliet', 'Kramer', 'Evers'
    ]
  },

  Portugal: {
    firstNames: [
      'Rodrigo', 'Martim', 'Afonso', 'Tomas', 'Tiago', 'Diogo', 'Lourenco', 'Miguel', 'Gabriel', 'Lucas',
      'Duarte', 'Goncalo', 'Guilherme', 'Santiago', 'Pedro', 'Salvador', 'Joao', 'Rafael', 'Francisco', 'Vicente',
      'Andre', 'Bruno', 'Dinis', 'Gustavo', 'Mateus', 'Ruben', 'Fabio'
    ],
    lastNames: [
      'Ferreira', 'Silva', 'Santos', 'Oliveira', 'Pereira', 'Costa', 'Martins', 'Sousa', 'Rodrigues', 'Fernandes',
      'Goncalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira',
      'Correia', 'Mendes', 'Nunes', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha', 'Neves', 'Coelho', 'Cunha',
      'Pires', 'Ramos', 'Reis', 'Simoes', 'Faria', 'Borges', 'Tavares'
    ]
  },
  Brazil: {
    firstNames: [
      'Gabriel', 'Lucas', 'Matheus', 'Guilherme', 'Gustavo', 'Felipe', 'Rafael', 'Leonardo', 'Vinicius', 'Rodrigo',
      'Pedro', 'Thiago', 'Bruno', 'Caio', 'Eduardo', 'Diego', 'Henrique', 'Vitor', 'Daniel', 'Samuel',
      'Arthur', 'Igor', 'Renan', 'Davi', 'Murilo', 'Otavio', 'Brenner'
    ],
    lastNames: [
      'Barbosa', 'Ribeiro', 'Nascimento', 'Carvalho', 'Araujo', 'Souza', 'Lima', 'Rocha', 'Dias', 'Ramos',
      'Moreira', 'Alves', 'Castro', 'Monteiro', 'Mendes', 'Barros', 'Freitas', 'Cardozo', 'Correia', 'Cunha',
      'Farias', 'Nogueira', 'Guimaraes', 'Borges', 'Pacheco', 'Miranda', 'Rezende', 'Fonseca', 'Antunes', 'Silveira',
      'Prado', 'Peixoto', 'Medeiros', 'Moura', 'Viana', 'Pinheiro', 'Macedo'
    ]
  },
  Argentina: {
    firstNames: [
      'Joaquin', 'Bautista', 'Santino', 'Valentin', 'Tomas', 'Facundo', 'Benjamin', 'Lautaro', 'Thiago', 'Agustin',
      'Nicolas', 'Franco', 'Julian', 'Martin', 'Nahuel', 'Lucas', 'Matias', 'Santiago', 'Ignacio', 'Rodrigo',
      'Ramiro', 'Emiliano', 'Gonzalo', 'Luciano', 'Manuel', 'Maxi', 'Enzo'
    ],
    lastNames: [
      'Rossi', 'Benitez', 'Medina', 'Herrera', 'Castro', 'Guzman', 'Rios', 'Peralta', 'Ibanez', 'Romero',
      'Cardozo', 'Maidana', 'Carrizo', 'Acuna', 'Coronel', 'Quiroga', 'Farias', 'Vera', 'Godoy', 'Lucero',
      'Paez', 'Villalba', 'Luna', 'Dominguez', 'Ferreyra', 'Toledo', 'Ponce', 'Roldan', 'Juarez', 'Bustos',
      'Figueroa', 'Arias', 'Cabrera', 'Leiva', 'Sosa', 'Montenegro', 'Escobar'
    ]
  },
  Belgium: {
    firstNames: [
      'Lucas', 'Louis', 'Nathan', 'Arthur', 'Noah', 'Maxime', 'Jules', 'Thomas', 'Milan', 'Hugo',
      'Liam', 'Gabriel', 'Victor', 'Mathis', 'Adam', 'Alexander', 'Elias', 'Robin', 'Simon', 'Emile',
      'Vincent', 'Ruben', 'Kevin', 'Cedric', 'Axel', 'Arno', 'Gilles'
    ],
    lastNames: [
      'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Willems', 'Mertens', 'Claes', 'Goossens', 'Wouters', 'De Smet',
      'Vermeulen', 'Pauwels', 'Hermans', 'Aerts', 'Michiels', 'Martens', 'Thijs', 'Smets', 'Devos', 'Hendrickx',
      'Coppens', 'Van Damme', 'De Ridder', 'Dubois', 'Lambert', 'Dupont', 'Fontaine', 'Leroy', 'Bertrand', 'Renard',
      'Collet', 'Denis', 'Dumont', 'Gerard', 'Martin', 'Vandamme', 'Carlier'
    ]
  },
  Croatia: {
    firstNames: [
      'Luka', 'Ivan', 'Marko', 'David', 'Filip', 'Petar', 'Josip', 'Jakov', 'Mateo', 'Fran',
      'Leon', 'Borna', 'Roko', 'Ante', 'Mihael', 'Lovro', 'Karlo', 'Marin', 'Toni', 'Domagoj',
      'Nikola', 'Bruno', 'Gabriel', 'Tin', 'Dario', 'Kristijan', 'Stipe'
    ],
    lastNames: [
      'Horvat', 'Kovacevic', 'Babic', 'Maric', 'Juric', 'Novak', 'Kovacic', 'Vukovic', 'Knezevic', 'Markovic',
      'Petrovic', 'Tomic', 'Bosnjak', 'Radic', 'Grgic', 'Pavlic', 'Kolar', 'Vidovic', 'Simic', 'Blazevic',
      'Lovric', 'Grubisic', 'Bozic', 'Peric', 'Varga', 'Loncar', 'Filipovic', 'Katic', 'Saric', 'Pavic',
      'Matos', 'Bradaric', 'Jurcevic', 'Vranjes', 'Basic', 'Bilic', 'Olic'
    ]
  },
  Japan: {
    firstNames: [
      'Ren', 'Haruto', 'Sota', 'Yuto', 'Riku', 'Kaito', 'Minato', 'Sora', 'Takumi', 'Daiki',
      'Ryota', 'Kensuke', 'Shota', 'Kota', 'Naoki', 'Kazuki', 'Tomoya', 'Hayato', 'Yuma', 'Ryusei',
      'Taichi', 'Yuya', 'Keisuke', 'Tsubasa', 'Shinji', 'Kohei', 'Aoi'
    ],
    lastNames: [
      'Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato',
      'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Saito', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu',
      'Yamazaki', 'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Yamashita', 'Ishikawa', 'Nakajima', 'Maeda', 'Fujiwara',
      'Ogawa', 'Goto', 'Okada', 'Hasegawa', 'Murakami', 'Endo', 'Aoki'
    ]
  },
  Scotland: {
    firstNames: ['Callum', 'Andrew', 'Scott', 'Liam', 'Kieran', 'Ryan', 'Lewis', 'Craig', 'Fraser', 'Aaron', 'Ross', 'Stuart', 'Ewan', 'Grant', 'Jamie'],
    lastNames: ['Robertson', 'McGregor', 'McGinn', 'McTominay', 'Tierney', 'Christie', 'Armstrong', 'Fraser', 'Hendry', 'Campbell', 'Stewart', 'Murray', 'MacLeod', 'Ferguson', 'Douglas', 'Gordon']
  },
  Wales: {
    firstNames: ['Gareth', 'Aaron', 'Ben', 'Harry', 'Daniel', 'Joe', 'Ethan', 'Brennan', 'David', 'Tom', 'Owen', 'Morgan', 'Connor', 'Rhys'],
    lastNames: ['Bale', 'Ramsey', 'Davies', 'Wilson', 'James', 'Rodon', 'Ampadu', 'Johnson', 'Brooks', 'Williams', 'Roberts', 'Evans', 'Thomas', 'Hughes', 'Griffiths']
  },
  Ireland: {
    firstNames: ['Seamus', 'Evan', 'Caoimhin', 'Nathan', 'Josh', 'Chiedozie', 'Callum', 'Jason', 'Adam', 'Shane', 'Robbie', 'Conor', 'Dara', 'Troy'],
    lastNames: ['Coleman', 'Ferguson', 'Kelleher', 'Collins', 'Cullen', 'Ogbene', 'Knight', 'Idah', 'Duffy', 'Brady', 'Doherty', 'Byrne', 'Murphy', 'Kelly', 'OConnor']
  },
  Austria: {
    firstNames: ['David', 'Marcel', 'Konrad', 'Christoph', 'Marko', 'Xaver', 'Stefan', 'Philipp', 'Michael', 'Patrick', 'Kevin', 'Florian', 'Maximilian', 'Lukas'],
    lastNames: ['Alaba', 'Sabitzer', 'Laimer', 'Baumgartner', 'Arnautovic', 'Schlager', 'Posch', 'Lienhart', 'Gregoritsch', 'Wimmer', 'Danso', 'Grillitsch', 'Wober', 'Bauer', 'Gruber']
  },
  Switzerland: {
    firstNames: ['Granit', 'Manuel', 'Yann', 'Breel', 'Remo', 'Denis', 'Fabian', 'Ruben', 'Noah', 'Michel', 'Silvan', 'Dan', 'Gregor', 'Nico'],
    lastNames: ['Xhaka', 'Akanji', 'Sommer', 'Embolo', 'Freuler', 'Zakaria', 'Schar', 'Vargas', 'Okafor', 'Aebischer', 'Widmer', 'Ndoye', 'Kobel', 'Elvedi', 'Rodriguez']
  },
  Denmark: {
    firstNames: ['Christian', 'Pierre', 'Kasper', 'Rasmus', 'Joakim', 'Andreas', 'Mikkel', 'Jonas', 'Morten', 'Jesper', 'Yussuf', 'Simon', 'Mathias', 'Victor'],
    lastNames: ['Eriksen', 'Hojbjerg', 'Schmeichel', 'Hojlund', 'Maehle', 'Christensen', 'Damsgaard', 'Wind', 'Hjulmand', 'Lindstrom', 'Poulsen', 'Kjaer', 'Jensen', 'Andersen', 'Nielsen']
  },
  Norway: {
    firstNames: ['Erling', 'Martin', 'Alexander', 'Sander', 'Kristoffer', 'Julian', 'Oscar', 'Morten', 'Patrick', 'Jorgen', 'Fredrik', 'Birger', 'Andreas', 'Antonio'],
    lastNames: ['Haaland', 'Odegaard', 'Sorloth', 'Berge', 'Ajer', 'Ryerson', 'Bobb', 'Thorsby', 'Berg', 'Strand', 'Aursnes', 'Meling', 'Schjelderup', 'Nusa', 'Solbakken']
  },
  Sweden: {
    firstNames: ['Alexander', 'Viktor', 'Dejan', 'Emil', 'Victor', 'Anthony', 'Jesper', 'Hugo', 'Lucas', 'Ludwig', 'Robin', 'Mattias', 'Carl', 'Jens'],
    lastNames: ['Isak', 'Gyokeres', 'Kulusevski', 'Forsberg', 'Lindelof', 'Elanga', 'Karlstrom', 'Larsson', 'Bergvall', 'Augustinsson', 'Olsen', 'Svanberg', 'Starfelt', 'Cajuste', 'Johansson']
  },
  Turkey: {
    firstNames: ['Hakan', 'Arda', 'Kenan', 'Orkun', 'Ferdi', 'Kerem', 'Baris', 'Merih', 'Caglar', 'Mert', 'Ismail', 'Salih', 'Yusuf', 'Emre', 'Altay'],
    lastNames: ['Calhanoglu', 'Guler', 'Yildiz', 'Kokcu', 'Kadioglu', 'Akturkoglu', 'Yilmaz', 'Demiral', 'Soyuncu', 'Muldur', 'Yuksek', 'Ozcan', 'Yazici', 'Bayindir', 'Demir']
  },
  Greece: {
    firstNames: ['Vangelis', 'Kostas', 'Konstantinos', 'Fotis', 'Christos', 'Odysseas', 'Dimitris', 'Petros', 'Georgios', 'Tasos', 'Lazaros', 'Pantelis', 'Manolis', 'Andreas'],
    lastNames: ['Pavlidis', 'Tsimikas', 'Mavropanos', 'Ioannidis', 'Tzolis', 'Vlachodimos', 'Pelkas', 'Mantalos', 'Masouras', 'Bakasetas', 'Rota', 'Hatzidiakos', 'Siopis', 'Koulierakis', 'Papadopoulos']
  },
  Ukraine: {
    firstNames: ['Mykhailo', 'Oleksandr', 'Artem', 'Heorhiy', 'Viktor', 'Illia', 'Vitalii', 'Anatoliy', 'Ruslan', 'Taras', 'Mykola', 'Roman', 'Andriy', 'Yukhym'],
    lastNames: ['Mudryk', 'Zinchenko', 'Dovbyk', 'Sudakov', 'Tsygankov', 'Zabarnyi', 'Mykolenko', 'Trubin', 'Malinovskyi', 'Stepanenko', 'Shaparenko', 'Yaremchuk', 'Lunin', 'Konoplia', 'Matviienko']
  },
  Poland: {
    firstNames: ['Robert', 'Piotr', 'Wojciech', 'Jakub', 'Nicola', 'Sebastian', 'Matty', 'Jan', 'Przemyslaw', 'Krzysztof', 'Karol', 'Bartosz', 'Lukasz', 'Kacper'],
    lastNames: ['Lewandowski', 'Zielinski', 'Szczesny', 'Kiwior', 'Zalewski', 'Szymanski', 'Cash', 'Bednarek', 'Frankowski', 'Piatek', 'Swiderski', 'Bereszynski', 'Skorupski', 'Urbanski', 'Kowalski']
  },
  Czechia: {
    firstNames: ['Tomas', 'Patrik', 'Vladimir', 'Adam', 'Ladislav', 'Ondrej', 'Antonin', 'Jindrich', 'David', 'Martin', 'Lukas', 'Jan', 'Matej', 'Vaclav'],
    lastNames: ['Soucek', 'Schick', 'Coufal', 'Hlozek', 'Krejci', 'Lingr', 'Barak', 'Stanek', 'Doudera', 'Vitik', 'Provod', 'Kuchta', 'Kovar', 'Cerny', 'Novak']
  },
  Serbia: {
    firstNames: ['Dusan', 'Aleksandar', 'Sergej', 'Nikola', 'Luka', 'Strahinja', 'Filip', 'Predrag', 'Sasa', 'Ivan', 'Andrija', 'Nemanja', 'Milos', 'Djordje'],
    lastNames: ['Vlahovic', 'Mitrovic', 'Milinkovic', 'Milenkovic', 'Jovic', 'Pavlovic', 'Kostic', 'Rajkovic', 'Lukic', 'Ilic', 'Zivkovic', 'Gudelj', 'Veljkovic', 'Petrovic', 'Samardzic']
  },
  Hungary: {
    firstNames: ['Dominik', 'Roland', 'Milos', 'Willi', 'Peter', 'Barnabas', 'Daniel', 'Andras', 'Attila', 'Loic', 'Bendeguz', 'Adam', 'Zsolt', 'Botond'],
    lastNames: ['Szoboszlai', 'Sallai', 'Kerkez', 'Orban', 'Gulacsi', 'Varga', 'Gazdag', 'Schafer', 'Szalai', 'Nego', 'Bolla', 'Nagy', 'Kalmar', 'Balogh', 'Kovacs']
  },
  Romania: {
    firstNames: ['Radu', 'Nicolae', 'Dennis', 'Valentin', 'Razvan', 'Andrei', 'Marius', 'Florin', 'Nicusor', 'Denis', 'Ianis', 'George', 'Alexandru', 'Darius'],
    lastNames: ['Dragusin', 'Stanciu', 'Man', 'Mihaila', 'Marin', 'Ratiu', 'Nita', 'Bancu', 'Dragus', 'Hagi', 'Puscas', 'Cicaldau', 'Olaru', 'Burca', 'Popescu']
  },
  Bulgaria: {
    firstNames: ['Kiril', 'Ilia', 'Georgi', 'Valentin', 'Viktor', 'Dimitar', 'Martin', 'Filip', 'Ivan', 'Radoslav', 'Aleksandar', 'Simeon', 'Stanislav', 'Ivaylo'],
    lastNames: ['Despodov', 'Gruev', 'Kostadinov', 'Antov', 'Popov', 'Mitov', 'Minchev', 'Krastev', 'Turitsov', 'Kirilov', 'Kolev', 'Petkov', 'Shopov', 'Chochev', 'Ivanov']
  },
  Slovakia: {
    firstNames: ['Milan', 'Stanislav', 'David', 'Ondrej', 'Juraj', 'Lukas', 'Martin', 'Tomas', 'Peter', 'Norbert', 'Robert', 'Denis', 'Ivan', 'Laszlo'],
    lastNames: ['Skriniar', 'Lobotka', 'Hancko', 'Duda', 'Kucka', 'Haraslin', 'Dubravka', 'Suslov', 'Pekarik', 'Gyomber', 'Bozenik', 'Vavro', 'Schranz', 'Benes', 'Kovac']
  },
  Slovenia: {
    firstNames: ['Jan', 'Benjamin', 'Jaka', 'Adam', 'Timi', 'Petar', 'Erik', 'Andraz', 'Zan', 'Sandi', 'Vanja', 'Jon', 'Miha', 'David'],
    lastNames: ['Oblak', 'Sesko', 'Bijol', 'Cerin', 'Elsnik', 'Stojanovic', 'Janza', 'Sporar', 'Karnicnik', 'Lovric', 'Drkusic', 'Stankovic', 'Blazic', 'Brezec', 'Novak']
  },
  Cyprus: {
    firstNames: ['Ioannis', 'Kostas', 'Grigoris', 'Pieros', 'Andreas', 'Nikolas', 'Alex', 'Charalampos', 'Stelios', 'Marinos', 'Konstantinos', 'Demetris'],
    lastNames: ['Pittas', 'Artymatas', 'Kastanos', 'Sotiriou', 'Karamanolis', 'Ioannou', 'Gogic', 'Charalampous', 'Andreou', 'Tzionis', 'Laifis', 'Mall']
  },
  Azerbaijan: {
    firstNames: ['Emin', 'Mahir', 'Ramil', 'Toral', 'Elvin', 'Bahlul', 'Renat', 'Shahrudin', 'Musa', 'Aleksey', 'Abbas', 'Coşqun'],
    lastNames: ['Makhmudov', 'Emreli', 'Sheydaev', 'Bayramov', 'Jafarquliyev', 'Mustafazada', 'Dadashov', 'Magomedaliyev', 'Gurbanli', 'Isaev', 'Huseynov', 'Diniyev']
  },
  Israel: {
    firstNames: ['Manor', 'Oscar', 'Liel', 'Dor', 'Omri', 'Eli', 'Miguel', 'Mohammad', 'Neta', 'Sean', 'Tai', 'Anan'],
    lastNames: ['Solomon', 'Gloukh', 'Abada', 'Turgeman', 'Gandelman', 'Dasa', 'Vitor', 'AbuFani', 'Lavi', 'Goldberg', 'Baribo', 'Khalaili']
  },
  Iceland: {
    firstNames: ['Gylfi', 'Albert', 'Hakon', 'Orri', 'Johann', 'Sverrir', 'Victor', 'Andri', 'Jon', 'Mikael', 'Isak', 'Kolbeinn'],
    lastNames: ['Sigurdsson', 'Gudmundsson', 'Haraldsson', 'Oskarsson', 'Berg', 'Ingason', 'Palsson', 'Gudjohnsen', 'Thorsteinsson', 'Ellertsson', 'Johannesson', 'Finnsson']
  },
  Finland: {
    firstNames: ['Lukas', 'Teemu', 'Joel', 'Glen', 'Robin', 'Oliver', 'Robert', 'Rasmus', 'Fredrik', 'Ilmari', 'Benjamin', 'Kaan'],
    lastNames: ['Hradecky', 'Pukki', 'Pohjanpalo', 'Kamara', 'Lod', 'Antman', 'Taylor', 'Schuller', 'Jensen', 'Niskanen', 'Kallman', 'Kairinen']
  },
  Uruguay: {
    firstNames: ['Federico', 'Darwin', 'Ronald', 'Manuel', 'Rodrigo', 'Jose', 'Nahitan', 'Mathias', 'Facundo', 'Giorgian', 'Nicolas', 'Sergio', 'Maximiliano', 'Agustin'],
    lastNames: ['Valverde', 'Nunez', 'Araujo', 'Ugarte', 'Bentancur', 'Gimenez', 'Nandez', 'Olivera', 'Pellistri', 'DeArrascaeta', 'DeLaCruz', 'Rochet', 'Araujo', 'Canobbio', 'Suarez']
  },
  Colombia: {
    firstNames: ['Luis', 'James', 'Jhon', 'Daniel', 'Jefferson', 'Richard', 'Davinson', 'Camilo', 'Johan', 'Rafael', 'Mateus', 'Jorge', 'Yaser', 'Juan'],
    lastNames: ['Diaz', 'Rodriguez', 'Arias', 'Munoz', 'Lerma', 'Rios', 'Sanchez', 'Vargas', 'Mojica', 'Borre', 'Uribe', 'Carrascal', 'Asprilla', 'Lucumi', 'Cuesta']
  },
  Ecuador: {
    firstNames: ['Moises', 'Piero', 'Pervis', 'Enner', 'Kendry', 'Willian', 'Felix', 'Angelo', 'Jeremy', 'Alan', 'Gonzalo', 'Kevin'],
    lastNames: ['Caicedo', 'Hincapie', 'Estupinan', 'Valencia', 'Paez', 'Pacho', 'Torres', 'Preciado', 'Sarmiento', 'Franco', 'Plata', 'Rodriguez']
  },
  Chile: {
    firstNames: ['Alexis', 'Ben', 'Dario', 'Gabriel', 'Paulo', 'Guillermo', 'Erick', 'Rodrigo', 'Victor', 'Marcelino', 'Eduardo', 'Brayan'],
    lastNames: ['Sanchez', 'Brereton', 'Osorio', 'Suazo', 'Diaz', 'Maripan', 'Pulgar', 'Echeverria', 'Davila', 'Nunez', 'Vargas', 'Cortes']
  },
  Nigeria: {
    firstNames: ['Victor', 'Ademola', 'Alex', 'Wilfred', 'Samuel', 'Ola', 'Calvin', 'Frank', 'Taiwo', 'Kelechi', 'Moses', 'Raphael', 'Stanley', 'Semi'],
    lastNames: ['Osimhen', 'Lookman', 'Iwobi', 'Ndidi', 'Chukwueze', 'Aina', 'Bassey', 'Onyeka', 'Awoniyi', 'Iheanacho', 'Simon', 'Onyedika', 'Nwabali', 'Ajayi', 'Boniface']
  },
  Senegal: {
    firstNames: ['Sadio', 'Nicolas', 'Pape', 'Idrissa', 'Kalidou', 'Ismaila', 'Iliman', 'Habib', 'Lamine', 'Moussa', 'Edouard', 'Boulaye', 'Pathé', 'Krépin'],
    lastNames: ['Mane', 'Jackson', 'Sarr', 'Gueye', 'Koulibaly', 'Sarr', 'Ndiaye', 'Diallo', 'Camara', 'Niakhate', 'Mendy', 'Dia', 'Ciss', 'Diatta', 'Diouf']
  },
  Morocco: {
    firstNames: ['Achraf', 'Brahim', 'Youssef', 'Sofyan', 'Nayef', 'Noussair', 'Azzedine', 'Hakim', 'Bilal', 'Yassine', 'Abde', 'Amine', 'Soufiane', 'Eliesse'],
    lastNames: ['Hakimi', 'Diaz', 'EnNesyri', 'Amrabat', 'Aguerd', 'Mazraoui', 'Ounahi', 'Ziyech', 'ElKhannouss', 'Bounou', 'Ezzalzouli', 'Adli', 'Rahimi', 'BenSeghir', 'Saiss']
  },
  IvoryCoast: {
    firstNames: ['Sébastien', 'Franck', 'Simon', 'Nicolas', 'Oumar', 'Evan', 'Odilon', 'Seko', 'Ibrahim', 'Jean', 'Wilfried', 'Karim', 'Yahia', 'Amad'],
    lastNames: ['Haller', 'Kessie', 'Adingra', 'Pepe', 'Diakite', 'Ndicka', 'Kossounou', 'Fofana', 'Sangare', 'Seri', 'Zaha', 'Konate', 'Fofana', 'Diallo', 'Boly']
  },
  Ghana: {
    firstNames: ['Mohammed', 'Thomas', 'Jordan', 'Antoine', 'Tariq', 'Inaki', 'Abdul', 'Kamaldeen', 'Ernest', 'Alexander', 'Salis', 'Gideon', 'Lawrence', 'Osman'],
    lastNames: ['Kudus', 'Partey', 'Ayew', 'Semenyo', 'Lamptey', 'Williams', 'Fatawu', 'Sulemana', 'Nuamah', 'Djiku', 'Samed', 'Mensah', 'AtiZigi', 'Bukari', 'Salisu']
  },
  Egypt: {
    firstNames: ['Mohamed', 'Omar', 'Mostafa', 'Trezeguet', 'Emam', 'Marwan', 'Hamdy', 'Ahmed', 'Ramy', 'Zizo', 'Nabil', 'Ibrahim'],
    lastNames: ['Salah', 'Marmoush', 'Mohamed', 'Hassan', 'Ashour', 'Attia', 'Fathy', 'Hegazi', 'Rabia', 'Sayed', 'Donga', 'Adel']
  },
  Cameroon: {
    firstNames: ['Bryan', 'Andre', 'Carlos', 'Vincent', 'Frank', 'nouhou', 'Christopher', 'Jean', 'Georges', 'Christian', 'Karl', 'Arthur'],
    lastNames: ['Mbeumo', 'Onana', 'Baleba', 'Aboubakar', 'Anguissa', 'Tolo', 'Wooh', 'Castelletto', 'Nkoudou', 'Bassogog', 'Toko', 'Avom']
  },
  SouthKorea: {
    firstNames: ['Heungmin', 'Kangin', 'Minjae', 'Heechan', 'Jaesung', 'Inbeom', 'Youngwoo', 'Hyunjun', 'Seungho', 'Jisoo', 'Guesung', 'Hyeonwoo'],
    lastNames: ['Son', 'Lee', 'Kim', 'Hwang', 'Lee', 'Hwang', 'Seol', 'Yang', 'Paik', 'Kim', 'Cho', 'Jo', 'Park', 'Jung', 'Bae']
  },
  Australia: {
    firstNames: ['Mathew', 'Harry', 'Jackson', 'Riley', 'Craig', 'Cameron', 'Aiden', 'Jordan', 'Kusini', 'Nestory', 'Connor', 'Keanu'],
    lastNames: ['Ryan', 'Souttar', 'Irvine', 'McGree', 'Goodwin', 'Burgess', 'ONeill', 'Bos', 'Yengi', 'Irankunda', 'Metcalfe', 'Baccus']
  },
  USA: {
    firstNames: ['Christian', 'Weston', 'Tyler', 'Antonee', 'Giovanni', 'Folarin', 'Timothy', 'Yunus', 'Chris', 'Brenden', 'Ricardo', 'Matt', 'Josh', 'Johnny'],
    lastNames: ['Pulisic', 'McKennie', 'Adams', 'Robinson', 'Reyna', 'Balogun', 'Weah', 'Musah', 'Richards', 'Aaronson', 'Pepi', 'Turner', 'Sargent', 'Cardoso', 'Dest']
  },
  Mexico: {
    firstNames: ['Santiago', 'Edson', 'Raul', 'Hirving', 'Johan', 'Cesar', 'Luis', 'Orbelin', 'Julian', 'Jorge', 'Roberto', 'Alexis'],
    lastNames: ['Gimenez', 'Alvarez', 'Jimenez', 'Lozano', 'Vasquez', 'Montes', 'Chavez', 'Pineda', 'Quinones', 'Sanchez', 'Alvarado', 'Vega']
  },
  Canada: {
    firstNames: ['Alphonso', 'Jonathan', 'Stephen', 'Tajon', 'Alistair', 'Moise', 'Cyle', 'Ismael', 'Liam', 'Derek', 'Maxime', 'Jacob'],
    lastNames: ['Davies', 'David', 'Eustaquio', 'Buchanan', 'Johnston', 'Bombito', 'Larin', 'Kone', 'Millar', 'Cornelius', 'Crepeau', 'Shaffelburg']
  }
};

// 国籍リスト（欧州全クラブ母国＋南米・アフリカ・アジア・北中米・オセアニア：全52カ国）
const NATIONALITIES = [
  'England', 'Scotland', 'Wales', 'Ireland',
  'France', 'Spain', 'Germany', 'Italy', 'Netherlands', 'Portugal', 'Belgium', 'Croatia',
  'Austria', 'Switzerland', 'Denmark', 'Norway', 'Sweden', 'Turkey', 'Greece', 'Ukraine',
  'Poland', 'Czechia', 'Serbia', 'Hungary', 'Romania', 'Bulgaria', 'Slovakia', 'Slovenia',
  'Cyprus', 'Azerbaijan', 'Israel', 'Iceland', 'Finland',
  'Brazil', 'Argentina', 'Uruguay', 'Colombia', 'Ecuador', 'Chile',
  'Nigeria', 'Senegal', 'Morocco', 'IvoryCoast', 'Ghana', 'Egypt', 'Cameroon',
  'Japan', 'SouthKorea', 'Australia', 'USA', 'Mexico', 'Canada'
];

/**
 * Windows等のPC環境でも確実に美しい国旗を描画するためのインラインSVG国旗マップ（比率3:2）
 */
const NATIONALITY_FLAG_SVG = {
  England: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><rect x="7" width="4" height="12" fill="#cf142b"/><rect y="4" width="18" height="4" fill="#cf142b"/></svg>',
  Scotland: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#005eb8"/><path d="M0,0 L18,12 M18,0 L0,12" stroke="#ffffff" stroke-width="2.4"/></svg>',
  Wales: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#ffffff"/><rect y="6" width="18" height="6" fill="#00ab39"/><path d="M5,8 Q9,3 13,7 Q10,9 5,8 Z" fill="#d30731"/></svg>',
  Ireland: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#169b62"/><rect x="6" width="6" height="12" fill="#ffffff"/><rect x="12" width="6" height="12" fill="#ff883e"/></svg>',
  France: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#002395"/><rect x="6" width="6" height="12" fill="#ffffff"/><rect x="12" width="6" height="12" fill="#ed2939"/></svg>',
  Spain: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="3" fill="#aa151b"/><rect y="3" width="18" height="6" fill="#f1bf00"/><rect y="9" width="18" height="3" fill="#aa151b"/><rect x="3.5" y="4.5" width="2" height="3" fill="#aa151b" rx="0.5"/></svg>',
  Germany: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#000000"/><rect y="4" width="18" height="4" fill="#dd0000"/><rect y="8" width="18" height="4" fill="#ffce00"/></svg>',
  Italy: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#009246"/><rect x="6" width="6" height="12" fill="#ffffff"/><rect x="12" width="6" height="12" fill="#ce2b37"/></svg>',
  Netherlands: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ae1c28"/><rect y="4" width="18" height="4" fill="#ffffff"/><rect y="8" width="18" height="4" fill="#21468b"/></svg>',
  Portugal: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="7" height="12" fill="#006600"/><rect x="7" width="11" height="12" fill="#ff0000"/><circle cx="7" cy="6" r="2.2" fill="#ffcc00"/><circle cx="7" cy="6" r="1.3" fill="#ffffff"/><rect x="6.5" y="5.2" width="1" height="1.6" fill="#002277"/></svg>',
  Brazil: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#009b3a"/><polygon points="9,1.5 16,6 9,10.5 2,6" fill="#fedf00"/><circle cx="9" cy="6" r="2.2" fill="#002776"/><path d="M 7.2 6.5 Q 9 5.2 10.8 5.6" stroke="#ffffff" stroke-width="0.5" fill="none"/></svg>',
  Argentina: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#74acdf"/><rect y="4" width="18" height="4" fill="#ffffff"/><rect y="8" width="18" height="4" fill="#74acdf"/><circle cx="9" cy="6" r="1.3" fill="#f6b40e"/><circle cx="9" cy="6" r="0.6" fill="#85340a"/></svg>',
  Belgium: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#000000"/><rect x="6" width="6" height="12" fill="#ffd90c"/><rect x="12" width="6" height="12" fill="#ed2939"/></svg>',
  Croatia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ff0000"/><rect y="4" width="18" height="4" fill="#ffffff"/><rect y="8" width="18" height="4" fill="#171796"/><rect x="7.5" y="4.2" width="3" height="3.6" fill="#ff0000" stroke="#ffffff" stroke-width="0.3"/><rect x="8.3" y="4.2" width="0.7" height="1.8" fill="#ffffff"/><rect x="9.8" y="4.2" width="0.7" height="1.8" fill="#ffffff"/><rect x="7.5" y="6" width="0.8" height="1.8" fill="#ffffff"/><rect x="9" y="6" width="0.8" height="1.8" fill="#ffffff"/></svg>',
  Japan: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><circle cx="9" cy="6" r="3.2" fill="#bc002d"/></svg>',
  Austria: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ed2939"/><rect y="4" width="18" height="4" fill="#ffffff"/><rect y="8" width="18" height="4" fill="#ed2939"/></svg>',
  Switzerland: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#d52b1e"/><rect x="7.6" y="2.6" width="2.8" height="6.8" fill="#ffffff"/><rect x="5.6" y="4.6" width="6.8" height="2.8" fill="#ffffff"/></svg>',
  Denmark: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#c60c30"/><rect x="5" width="2.2" height="12" fill="#ffffff"/><rect y="4.9" width="18" height="2.2" fill="#ffffff"/></svg>',
  Norway: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ba0c2f"/><rect x="4.6" width="3" height="12" fill="#ffffff"/><rect y="4.5" width="18" height="3" fill="#ffffff"/><rect x="5.3" width="1.6" height="12" fill="#00205b"/><rect y="5.2" width="18" height="1.6" fill="#00205b"/></svg>',
  Sweden: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#006aa7"/><rect x="5" width="2.4" height="12" fill="#fecc00"/><rect y="4.8" width="18" height="2.4" fill="#fecc00"/></svg>',
  Turkey: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#e30a17"/><circle cx="7.2" cy="6" r="2.8" fill="#ffffff"/><circle cx="8" cy="6" r="2.2" fill="#e30a17"/><circle cx="10.8" cy="6" r="0.9" fill="#ffffff"/></svg>',
  Greece: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#0d5eaf"/><rect y="1.4" width="18" height="1.3" fill="#ffffff"/><rect y="4" width="18" height="1.3" fill="#ffffff"/><rect y="6.6" width="18" height="1.3" fill="#ffffff"/><rect y="9.2" width="18" height="1.3" fill="#ffffff"/><rect width="7" height="6.6" fill="#0d5eaf"/><rect x="2.8" width="1.4" height="6.6" fill="#ffffff"/><rect y="2.6" width="7" height="1.4" fill="#ffffff"/></svg>',
  Ukraine: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#0057b7"/><rect y="6" width="18" height="6" fill="#ffd700"/></svg>',
  Poland: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#ffffff"/><rect y="6" width="18" height="6" fill="#dc143c"/></svg>',
  Czechia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#ffffff"/><rect y="6" width="18" height="6" fill="#d7141a"/><polygon points="0,0 8.5,6 0,12" fill="#11457e"/></svg>',
  Serbia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#c6363c"/><rect y="4" width="18" height="4" fill="#0c4076"/><rect y="8" width="18" height="4" fill="#ffffff"/><rect x="4.5" y="3.8" width="2.4" height="3.6" rx="0.8" fill="#ffffff" stroke="#e4b429" stroke-width="0.5"/></svg>',
  Hungary: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#cd2a3e"/><rect y="4" width="18" height="4" fill="#ffffff"/><rect y="8" width="18" height="4" fill="#436f4d"/></svg>',
  Romania: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#002b7f"/><rect x="6" width="6" height="12" fill="#fcd116"/><rect x="12" width="6" height="12" fill="#ce1126"/></svg>',
  Bulgaria: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ffffff"/><rect y="4" width="18" height="4" fill="#00966e"/><rect y="8" width="18" height="4" fill="#d62612"/></svg>',
  Slovakia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ffffff"/><rect y="4" width="18" height="4" fill="#0b4ea2"/><rect y="8" width="18" height="4" fill="#ee1c25"/><rect x="4.2" y="3.8" width="2.6" height="3.6" rx="0.8" fill="#ee1c25" stroke="#ffffff" stroke-width="0.4"/></svg>',
  Slovenia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ffffff"/><rect y="4" width="18" height="4" fill="#005da4"/><rect y="8" width="18" height="4" fill="#ed1c24"/><rect x="3.8" y="3" width="2.2" height="2.6" rx="0.5" fill="#005da4" stroke="#ffffff" stroke-width="0.3"/></svg>',
  Cyprus: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><ellipse cx="9" cy="5.4" rx="3.4" ry="1.8" fill="#d57800"/><path d="M6.2,8.4 L11.8,9.2 M11.8,8.4 L6.2,9.2" stroke="#4e5b31" stroke-width="0.8"/></svg>',
  Azerbaijan: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#00b5e2"/><rect y="4" width="18" height="4" fill="#ef3340"/><rect y="8" width="18" height="4" fill="#509e2f"/><circle cx="8.6" cy="6" r="1.4" fill="#ffffff"/><circle cx="9.1" cy="6" r="1.1" fill="#ef3340"/></svg>',
  Israel: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><rect y="1.4" width="18" height="1.8" fill="#0038b8"/><rect y="8.8" width="18" height="1.8" fill="#0038b8"/><polygon points="9,4 10.8,7.2 7.2,7.2" fill="none" stroke="#0038b8" stroke-width="0.7"/><polygon points="9,8 10.8,4.8 7.2,4.8" fill="none" stroke="#0038b8" stroke-width="0.7"/></svg>',
  Iceland: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#02529c"/><rect x="4.6" width="3" height="12" fill="#ffffff"/><rect y="4.5" width="18" height="3" fill="#ffffff"/><rect x="5.3" width="1.6" height="12" fill="#dc1e35"/><rect y="5.2" width="18" height="1.6" fill="#dc1e35"/></svg>',
  Finland: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><rect x="4.8" width="2.8" height="12" fill="#002f6c"/><rect y="4.6" width="18" height="2.8" fill="#002f6c"/></svg>',
  Uruguay: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><rect y="1.5" width="18" height="1.3" fill="#0038a8"/><rect y="4.2" width="18" height="1.3" fill="#0038a8"/><rect y="6.9" width="18" height="1.3" fill="#0038a8"/><rect y="9.6" width="18" height="1.3" fill="#0038a8"/><rect width="7" height="6.4" fill="#ffffff"/><circle cx="3.5" cy="3.2" r="1.6" fill="#fcd116"/></svg>',
  Colombia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#fcd116"/><rect y="6" width="18" height="3" fill="#003893"/><rect y="9" width="18" height="3" fill="#ce1126"/></svg>',
  Ecuador: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#ffdd00"/><rect y="6" width="18" height="3" fill="#034ea2"/><rect y="9" width="18" height="3" fill="#ed1c24"/><circle cx="9" cy="6" r="1.4" fill="#7c5c2e"/></svg>',
  Chile: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="6" fill="#ffffff"/><rect y="6" width="18" height="6" fill="#d52b1e"/><rect width="6.5" height="6" fill="#0039a6"/><circle cx="3.25" cy="3" r="1.1" fill="#ffffff"/></svg>',
  Nigeria: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#008751"/><rect x="6" width="6" height="12" fill="#ffffff"/><rect x="12" width="6" height="12" fill="#008751"/></svg>',
  Senegal: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#00853f"/><rect x="6" width="6" height="12" fill="#fdef42"/><rect x="12" width="6" height="12" fill="#e31b23"/><circle cx="9" cy="6" r="1.1" fill="#00853f"/></svg>',
  Morocco: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#c1272d"/><polygon points="9,3.5 10.6,8 6.8,5.3 11.2,5.3 7.4,8" fill="none" stroke="#006233" stroke-width="0.7"/></svg>',
  IvoryCoast: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#f77f00"/><rect x="6" width="6" height="12" fill="#ffffff"/><rect x="12" width="6" height="12" fill="#009e60"/></svg>',
  Ghana: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#cf0921"/><rect y="4" width="18" height="4" fill="#fcd20f"/><rect y="8" width="18" height="4" fill="#006b3f"/><circle cx="9" cy="6" r="1.1" fill="#000000"/></svg>',
  Egypt: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="4" fill="#ce1126"/><rect y="4" width="18" height="4" fill="#ffffff"/><rect y="8" width="18" height="4" fill="#000000"/><rect x="8" y="4.8" width="2" height="2.4" fill="#c09300"/></svg>',
  Cameroon: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#007a5e"/><rect x="6" width="6" height="12" fill="#ce1126"/><rect x="12" width="6" height="12" fill="#fcd116"/><circle cx="9" cy="6" r="1.1" fill="#fcd116"/></svg>',
  SouthKorea: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><circle cx="9" cy="6" r="2.8" fill="#cd2e3a"/><path d="M6.2,6 A2.8,2.8 0 0,0 11.8,6 A1.4,1.4 0 0,0 9,6 A1.4,1.4 0 0,1 6.2,6 Z" fill="#0047a0"/></svg>',
  Australia: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#00008b"/><rect width="7" height="5" fill="#012169"/><rect x="2.9" width="1.2" height="5" fill="#ffffff"/><rect y="1.9" width="7" height="1.2" fill="#ffffff"/><rect x="3.1" width="0.8" height="5" fill="#c8102e"/><rect y="2.1" width="7" height="0.8" fill="#c8102e"/><circle cx="13" cy="3.5" r="0.7" fill="#ffffff"/><circle cx="14.5" cy="6" r="0.7" fill="#ffffff"/><circle cx="13" cy="8.5" r="0.7" fill="#ffffff"/><circle cx="3.5" cy="8.5" r="1.1" fill="#ffffff"/></svg>',
  USA: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#ffffff"/><rect y="0" width="18" height="1.7" fill="#b22234"/><rect y="3.4" width="18" height="1.7" fill="#b22234"/><rect y="6.8" width="18" height="1.7" fill="#b22234"/><rect y="10.2" width="18" height="1.8" fill="#b22234"/><rect width="8" height="6.8" fill="#3c3b6e"/></svg>',
  Mexico: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" fill="#006847"/><rect x="6" width="6" height="12" fill="#ffffff"/><rect x="12" width="6" height="12" fill="#ce1126"/><circle cx="9" cy="6" r="1.3" fill="#6b4e2e"/></svg>',
  Canada: '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="4.5" height="12" fill="#ff0000"/><rect x="4.5" width="9" height="12" fill="#ffffff"/><rect x="13.5" width="4.5" height="12" fill="#ff0000"/><polygon points="9,3.2 10.2,6 11.4,5.6 10.6,7.4 9.3,7.4 9.3,8.8 8.7,8.8 8.7,7.4 7.4,7.4 6.6,5.6 7.8,6" fill="#ff0000"/></svg>'
};

const NATIONALITY_FLAG_FALLBACK_SVG = '<svg class="profile-flag-icon" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="#2b3137"/><circle cx="9" cy="6" r="4.2" fill="none" stroke="#8b949e" stroke-width="0.9"/><ellipse cx="9" cy="6" rx="2" ry="4.2" fill="none" stroke="#8b949e" stroke-width="0.7"/><line x1="4.8" y1="6" x2="13.2" y2="6" stroke="#8b949e" stroke-width="0.7"/></svg>';

function getNationalityFlagHtml(nat) {
  return NATIONALITY_FLAG_SVG[nat] || NATIONALITY_FLAG_FALLBACK_SVG;
}

/**
 * アバター右下に重ねる国旗バッジHTML（作戦ボード・名簿・ベンチ・クラブ詳細で共通利用）
 * 親要素（.cd-node-avatar-wrap / .roster-avatar-wrap）は position: relative であること
 */
function getPlayerFlagBadgeHtml(player) {
  if (!player) return '';
  const nat = player.nationality || '';
  const flagSvg = getNationalityFlagHtml(nat);
  const title = nat ? String(nat).replace(/"/g, '&quot;') : '';
  return `<span class="avatar-flag-badge"${title ? ` title="${title}"` : ''}>${flagSvg}</span>`;
}

// メイン適性に応じたサブ適性（secondaryPositions）候補プール
const SECONDARY_POSITION_POOLS = {
  GK: [[]],
  CB: [['LB'], ['RB'], ['DM'], ['LB', 'DM'], ['RB', 'DM'], []],
  LB: [['LM'], ['CB'], ['LW'], ['RB'], ['LM', 'LW']],
  RB: [['RM'], ['CB'], ['RW'], ['LB'], ['RM', 'RW']],
  SB: [['LM'], ['RM'], ['CB'], ['LW'], ['RW']],
  DM: [['CM'], ['CB'], ['CM', 'CB']],
  CM: [['DM'], ['AM'], ['LM'], ['RM'], ['DM', 'AM']],
  LM: [['LW'], ['LB'], ['RM'], ['AM'], ['LW', 'LB']],
  RM: [['RW'], ['RB'], ['LM'], ['AM'], ['RW', 'RB']],
  SM: [['LM'], ['RM'], ['LW'], ['RW'], ['AM']],
  AM: [['CM'], ['LW'], ['RW'], ['CF'], ['CM', 'CF']],
  LW: [['CF'], ['LM'], ['RW'], ['AM'], ['CF', 'LM']],
  RW: [['CF'], ['RM'], ['LW'], ['AM'], ['CF', 'RM']],
  WG: [['CF'], ['LW'], ['RW'], ['LM'], ['RM']],
  CF: [['LW'], ['RW'], ['AM'], ['LW', 'RW'], []]
};

// ポジション系統ごとの推奨背番号プール
const PREFERRED_SQUAD_NUMBERS = {
  GK: [1, 13, 23, 31, 40],
  CB: [4, 5, 6, 15, 24, 25, 26],
  LB: [3, 12, 21, 22, 23, 33],
  RB: [2, 12, 21, 24, 27, 32],
  SB: [2, 3, 12, 21, 22, 27, 33],
  DM: [6, 14, 16, 18, 28, 30],
  CM: [8, 16, 18, 20, 22, 29, 32],
  LM: [11, 7, 14, 17, 20, 25],
  RM: [7, 11, 14, 17, 20, 22],
  SM: [7, 11, 14, 17, 20, 21],
  AM: [10, 8, 19, 20, 21, 34],
  LW: [11, 7, 17, 19, 20, 29],
  RW: [7, 11, 17, 19, 20, 24],
  WG: [7, 11, 17, 19, 20, 29],
  CF: [9, 10, 11, 18, 19, 27]
};

// クラブ設備投資（3施設：Lv.1〜Lv.10・全クラブ共通固定費用、単位：£1k）
const FACILITY_DEFINITIONS = {
  stadium: {
    id: 'stadium',
    emblem: CLUB_EMBLEM_MAP['stadium'],
    code: 'COMMERCIAL HUB',
    iconLabel: 'STADIUM HUB',
    name: 'スタジアム周辺・商業設備',
    maxLevel: 10,
    // Lv.1->2: £1.0M ... Lv.9->10: £30.0M（全ディビジョン共通固定額）
    costs: [0, 1000, 2000, 3500, 5500, 8500, 12000, 17000, 23000, 30000],
    desc: 'スタジアム周辺の交通アクセス・物販コンコース・VIPラウンジを整備し、サポーター上限・グッズ物販効率・価格耐性を高めます（収容席数は「スタジアム・興行」の本拠地選択で変更）。',
    getEffectText: (lv) => {
      const n = Math.min(10, Math.max(1, Number(lv || 1)));
      const tiers = [
        '標準設備',
        '売店整備',
        '周辺歩道拡充',
        'コンコース改装',
        'ファンゾーン新設',
        '商業エリア拡張',
        'VIPラウンジ併設',
        '複合商業エリア',
        '大型エンターテインメント拠点',
        '最高峰パーク'
      ];
      const capBonus = (n - 1) * 2000;
      const merchPct = (n - 1) * 3;
      return `${tiers[n - 1]}（ファン上限+${capBonus.toLocaleString()} / 物販+${merchPct}%）`;
    },
    getNextEffectText: (lv) => lv >= 10 ? '最高水準の商業・ホスピタリティ設備に到達済' : 'サポーター上限+2,000・即時+600人・物販効率+3%'
  },
  training: {
    id: 'training',
    emblem: CLUB_EMBLEM_MAP['training'],
    code: 'TRAINING & MEDICAL',
    iconLabel: 'TRAINING',
    name: 'トレーニング＆メディカル施設',
    maxLevel: 10,
    // Lv.1->2: £800k ... Lv.9->10: £25.0M（全ディビジョン共通固定額）
    costs: [0, 800, 1600, 2800, 4500, 7000, 10000, 14000, 19000, 25000],
    desc: '最新鋭のコンディショニング機器とスポーツ医科学ラボを導入し、若手選手の年間成長スピード向上と連戦時のコンディション維持・負傷予防を実現します。',
    getEffectText: (lv) => {
      const tiers = [
        '地域練習グラウンド',
        '基本練習グラウンド',
        '整備済み練習場',
        '強化フィジカル設備',
        'クラブ専用トレーニング棟',
        '先進スポーツ医科学棟',
        '統合リカバリーセンター',
        'エリート育成コンプレックス',
        '欧州屈指の分析・育成拠点',
        '世界最高峰パフォーマンスラボ'
      ];
      return tiers[Math.min(9, Math.max(0, (lv || 1) - 1))];
    },
    getNextEffectText: (lv) => lv >= 10 ? '最高水準の育成・医療体制に到達済' : '若手育成効率の向上 ＆ 蓄積疲労・負傷リスク軽減'
  },
  scouting: {
    id: 'scouting',
    emblem: CLUB_EMBLEM_MAP['scouting'],
    code: 'GLOBAL SCOUTING NET',
    iconLabel: 'SCOUTING',
    name: 'グローバルスカウト網',
    maxLevel: 10,
    // Lv.1->2: £600k ... Lv.9->10: £20.0M（全ディビジョン共通固定額）
    costs: [0, 600, 1200, 2200, 3500, 5500, 8000, 11000, 15000, 20000],
    desc: '欧州主要国・南米・アジア各地に専属スカウト網を張り巡らせ、移籍リストに上がる実力派ターゲットの幅とアカデミー発掘精度を引き上げます。',
    getEffectText: (lv) => {
      const tiers = [
        '地元地域ネットワーク',
        '国内下部リーグ網',
        '国内全域ネットワーク',
        '近隣諸国スカウト派遣',
        '西欧エリア常駐網',
        '欧州主要リーグ常駐網',
        '全欧州タレント監視網',
        '大陸横断エリート情報網',
        'グローバル発掘ネットワーク',
        '全世界リアルタイム発掘網'
      ];
      return tiers[Math.min(9, Math.max(0, (lv || 1) - 1))];
    },
    getNextEffectText: (lv) => lv >= 10 ? '最高水準のスカウト網に到達済' : '欧州・各国リストアップ枠の拡大 ＆ 一流銘柄の発掘解禁'
  }
};

// ==========================================================================
// スタジアムプリセット・席別チケットランク・グッズ展開カタログ
// ==========================================================================

const STADIUM_PRESETS = [
  {
    id: 'community_park',
    name: 'コミュニティ・パーク',
    styleLabel: '地域密着スタンド',
    capacity: 3500,
    baseCapacity: 3500,
    buildCostK: 1000,
    maintenancePerMatchK: 18,
    turnoutBonus: 0.06,
    ticketDemandBonus: 1.00,
    merchDemandBonus: 0.96,
    vipToleranceBonus: -0.02,
    supporterGrowthBonus: 12,
    seatShare: { goal: 0, back: 0, main: 0.94, vip: 0.06 },
    summary: '4部規模に最適な地域密着型グラウンド（固定3,500席）。維持費が極めて低く満員の熱気を作りやすい設計です。'
  },
  {
    id: 'borough_ground',
    name: 'バロウ・テラス・グラウンド',
    styleLabel: '屋根付き4面スタンド',
    capacity: 7500,
    baseCapacity: 7500,
    buildCostK: 3200,
    maintenancePerMatchK: 45,
    turnoutBonus: 0.04,
    ticketDemandBonus: 1.00,
    merchDemandBonus: 0.98,
    vipToleranceBonus: 0.00,
    supporterGrowthBonus: 14,
    seatShare: { goal: 0.38, back: 0.32, main: 0.24, vip: 0.06 },
    summary: '3部クラブの標準となる屋根付き4面スタンド（固定7,500席）。4部からの昇格時における最初の拡張目標です。'
  },
  {
    id: 'county_arena',
    name: 'カウンティ・スポーツパーク',
    styleLabel: '地方中核スタジアム',
    capacity: 13000,
    baseCapacity: 13000,
    buildCostK: 8000,
    maintenancePerMatchK: 85,
    turnoutBonus: 0.02,
    ticketDemandBonus: 1.00,
    merchDemandBonus: 1.00,
    vipToleranceBonus: 0.01,
    supporterGrowthBonus: 16,
    seatShare: { goal: 0.36, back: 0.30, main: 0.27, vip: 0.07 },
    summary: '2部定着を見据えた機能的な地方中核スタジアム（固定13,000席）。1万人規模の動員で高い稼働率を保ちます。'
  },
  {
    id: 'heritage_ground',
    name: 'ヘリテージ・ブリック・グラウンド',
    styleLabel: '伝統レンガ建築',
    capacity: 20000,
    baseCapacity: 20000,
    buildCostK: 14000,
    maintenancePerMatchK: 140,
    turnoutBonus: 0.00,
    ticketDemandBonus: 1.00,
    merchDemandBonus: 1.00,
    vipToleranceBonus: 0.00,
    supporterGrowthBonus: 15,
    seatShare: { goal: 0.34, back: 0.30, main: 0.28, vip: 0.08 },
    summary: '伝統的なレンガ建築の堅実なスタジアム（固定20,000席）。1部・2部上位クラブの標準拠点です。'
  },
  {
    id: 'compact_fortress',
    name: 'コンパクト・フォートレス',
    styleLabel: '急勾配密着型',
    capacity: 25000,
    baseCapacity: 25000,
    buildCostK: 18000,
    maintenancePerMatchK: 340,
    turnoutBonus: 0.03,
    ticketDemandBonus: 1.03,
    merchDemandBonus: 1.05,
    vipToleranceBonus: 0.03,
    supporterGrowthBonus: 25,
    seatShare: { goal: 0.38, back: 0.28, main: 0.24, vip: 0.10 },
    summary: '急勾配スタンドで高い来場率を生む要塞（固定25,000席）。ファン2.2万人超から好採算です。'
  },
  {
    id: 'modern_bowl',
    name: 'モダン・ボウル・アリーナ',
    styleLabel: '流線型コンコース',
    capacity: 32000,
    baseCapacity: 32000,
    buildCostK: 45000,
    maintenancePerMatchK: 720,
    turnoutBonus: 0.02,
    ticketDemandBonus: 1.02,
    merchDemandBonus: 1.15,
    vipToleranceBonus: 0.06,
    supporterGrowthBonus: 30,
    seatShare: { goal: 0.28, back: 0.30, main: 0.28, vip: 0.14 },
    summary: '広い物販コンコースを備える万能アリーナ（固定32,000席）。維持費に見合う集客が必要です。'
  },
  {
    id: 'sky_arch_dome',
    name: 'スカイアーチ・ガラスドーム',
    styleLabel: '大アーチVIP特化',
    capacity: 40000,
    baseCapacity: 40000,
    buildCostK: 80000,
    maintenancePerMatchK: 1250,
    turnoutBonus: 0.03,
    ticketDemandBonus: 1.03,
    merchDemandBonus: 1.12,
    vipToleranceBonus: 0.14,
    supporterGrowthBonus: 35,
    seatShare: { goal: 0.24, back: 0.26, main: 0.30, vip: 0.20 },
    summary: '大型VIP設備を備えた近代ドーム（固定40,000席）。空席が多いと高額維持費で赤字化します。'
  },
  {
    id: 'grand_cathedral',
    name: 'グランド・カテドラル',
    styleLabel: '3層メガスタジアム',
    capacity: 50000,
    baseCapacity: 50000,
    buildCostK: 130000,
    maintenancePerMatchK: 1950,
    turnoutBonus: 0.04,
    ticketDemandBonus: 1.04,
    merchDemandBonus: 1.18,
    vipToleranceBonus: 0.12,
    supporterGrowthBonus: 50,
    seatShare: { goal: 0.28, back: 0.28, main: 0.26, vip: 0.18 },
    summary: 'メガクラブ級の超大型聖地（固定50,000席）。維持費が極めて高く満員級ファン基盤が必須です。'
  }
];

const TICKET_SEAT_TIERS = [
  {
    id: 'goal',
    name: 'ゴール裏',
    subLabel: '熱狂・立見ゾーン',
    d1FairPrice: 36,
    d2FairPrice: 26,
    minPrice: 14,
    maxPrice: 70,
    step: 2,
    elasticity: 1.65,
    moodWeight: 1.4
  },
  {
    id: 'back',
    name: 'バックスタンド',
    subLabel: '一般・ファミリー席',
    d1FairPrice: 58,
    d2FairPrice: 42,
    minPrice: 24,
    maxPrice: 100,
    step: 2,
    elasticity: 1.35,
    moodWeight: 1.0
  },
  {
    id: 'main',
    name: 'メインスタンド',
    subLabel: '中央上位指定席',
    d1FairPrice: 92,
    d2FairPrice: 66,
    minPrice: 40,
    maxPrice: 150,
    step: 5,
    elasticity: 1.10,
    moodWeight: 0.8
  },
  {
    id: 'vip',
    name: 'VIPボックス',
    subLabel: '専用ラウンジ付個室',
    d1FairPrice: 260,
    d2FairPrice: 180,
    minPrice: 100,
    maxPrice: 420,
    step: 10,
    elasticity: 0.78,
    moodWeight: 0.4
  }
];

const MERCHANDISE_CATALOG = [
  {
    id: 'scarf',
    name: 'マフラータオル',
    targetLabel: '全来場者・低原価定番',
    fixedCostK: 15,
    unitCost: 4,
    defaultPrice: 18,
    minPrice: 10,
    maxPrice: 34,
    step: 2,
    baseBuyRate: 0.34,
    elasticity: 1.35,
    audienceScope: 'all',
    supporterBonus: 8
  },
  {
    id: 'food_drink',
    name: 'スタジアムグルメ',
    targetLabel: '全来場者・高回転飲食',
    fixedCostK: 45,
    unitCost: 5,
    defaultPrice: 14,
    minPrice: 8,
    maxPrice: 24,
    step: 1,
    baseBuyRate: 0.56,
    elasticity: 1.25,
    audienceScope: 'all',
    supporterBonus: 10
  },
  {
    id: 'replica_kit',
    name: 'レプリカユニフォーム',
    targetLabel: '全来場者・中規模以上向け',
    fixedCostK: 75,
    unitCost: 26,
    defaultPrice: 75,
    minPrice: 45,
    maxPrice: 120,
    step: 5,
    baseBuyRate: 0.11,
    elasticity: 1.45,
    audienceScope: 'all',
    supporterBonus: 15
  },
  {
    id: 'kids_cap',
    name: 'キッズ＆キャップ',
    targetLabel: 'バック/メイン席客向け',
    fixedCostK: 25,
    unitCost: 7,
    defaultPrice: 24,
    minPrice: 14,
    maxPrice: 42,
    step: 2,
    baseBuyRate: 0.15,
    elasticity: 1.30,
    audienceScope: 'back_main',
    supporterBonus: 22
  },
  {
    id: 'collector_box',
    name: '限定マッチデーBOX',
    targetLabel: '全来場者・大型動員向け高固定費',
    fixedCostK: 115,
    unitCost: 42,
    defaultPrice: 120,
    minPrice: 80,
    maxPrice: 190,
    step: 5,
    baseBuyRate: 0.048,
    elasticity: 1.40,
    audienceScope: 'all',
    supporterBonus: 5
  },
  {
    id: 'vip_gift',
    name: 'VIPラウンジギフト',
    targetLabel: 'VIP席客限定・法人向け',
    fixedCostK: 65,
    unitCost: 38,
    defaultPrice: 165,
    minPrice: 100,
    maxPrice: 260,
    step: 5,
    baseBuyRate: 0.44,
    elasticity: 1.18,
    audienceScope: 'vip',
    supporterBonus: 6
  }
];

// ==========================================================================
// 純粋汎用ユーティリティ関数
// ==========================================================================

/**
 * ユーティリティ：整数の乱数 [min, max]
 */
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * ユーティリティ：数値を [min, max] に収める
 */
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * 通貨フォーマット（内部単位：£1K = 1,000ポンド -> 「£45.0M」「£500K」等の欧州標準スタイル）
 */
function getCurrencySymbol(countryCode = null) {
  if (typeof getCountryLeagueConfig === 'function') {
    const cfg = getCountryLeagueConfig(countryCode);
    if (cfg && cfg.currencySymbol) return cfg.currencySymbol;
  }
  return '£';
}
if (typeof window !== 'undefined') {
  window.getCurrencySymbol = getCurrencySymbol;
}

function formatMoney(kPounds, countryCode = null) {
  const sym = getCurrencySymbol(countryCode);
  if (typeof kPounds !== 'number' || Number.isNaN(kPounds)) return `${sym}0`;
  const rounded = Math.round(kPounds);
  if (rounded === 0) return `${sym}0`;
  const sign = rounded < 0 ? '-' : '';
  const absVal = Math.abs(rounded);

  if (absVal >= 1000) {
    const millions = absVal / 1000;
    return `${sign}${sym}${millions.toFixed(1)}M`;
  }
  return `${sign}${sym}${absVal.toLocaleString()}k`;
}

/**
 * 欧州基準の週給フォーマット（例: 25 -> 「£25k/週」または「€25k/週」）
 */
function formatWage(kWage, countryCode = null) {
  const sym = getCurrencySymbol(countryCode);
  const rounded = Math.round(kWage || 0);
  if (rounded === 0) return `${sym}0/週`;
  return `${sym}${rounded.toLocaleString()}k/週`;
}

/**
 * ポアソン分布に従う乱数を生成
 */
function samplePoisson(lambda) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1.0;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

function normalizeGrowthCurveId(curve) {
  if (!curve) return 'standard';
  if (LEGACY_GROWTH_CURVE_MAP[curve]) return LEGACY_GROWTH_CURVE_MAP[curve];
  if (GROWTH_CURVES.some(g => g.id === curve)) return curve;
  return 'standard';
}

function getGrowthCurveMeta(curve) {
  const norm = normalizeGrowthCurveId(curve);
  return GROWTH_CURVES.find(g => g.id === norm) || GROWTH_CURVES[2];
}

/**
 * 成長曲線（growthCurve）をランダムに決定
 */
function pickRandomGrowthCurve() {
  const r = Math.random();
  if (r < 0.14) return 'early_fade';
  if (r < 0.28) return 'early_long';
  if (r < 0.62) return 'standard';
  if (r < 0.76) return 'steady_iron';
  if (r < 0.90) return 'late_bloom';
  return 'fragile_genius';
}

function getGrowthCurveLabel(curve) {
  return getGrowthCurveMeta(curve).label;
}

// ==========================================================================
// リアルシミュレーション拡張マスタ定義
// ==========================================================================

// 試合中の自動交代方針定義
const SUB_POLICY_DEFINITIONS = {
  balanced: {
    id: 'balanced',
    label: 'バランス（標準）',
    desc: '後半60〜80分に疲労した選手と低評価選手をバランス良く交代します。'
  },
  fatigue: {
    id: 'fatigue',
    label: '疲労温存重視',
    desc: '後半55分から蓄積疲労の高い主力選手を積極的に下げて怪我と消耗を防ぎます。'
  },
  defensive_lead: {
    id: 'defensive_lead',
    label: 'リード時守備固め',
    desc: 'リードしている展開では後半65分以降にDF/DMを優先投入して逃げ切りを図ります。'
  },
  attack_chase: {
    id: 'attack_chase',
    label: 'ビハインド時攻勢',
    desc: '引き分け・ビハインド時に攻撃的MF/WG/CFを早期投入して同点・逆転を狙います。'
  }
};

// チーム内序列（Squad Status）ラベル
const SQUAD_STATUS_LABELS = {
  key: '絶対的主力',
  first_team: 'レギュラー',
  rotation: 'ローテーション',
  prospect: '若手有望株'
};

// 胸スポンサー企業テンプレート（単位：£1K、全16社）
const SPONSOR_TEMPLATES = [
  { id: 'sp_global_fin', name: 'Apex Global Bank', sector: '国際金融', tier: 'top', baseAnnual: 18000, clBonus: 5000, titleBonus: 7000, relegationPenaltyPct: 45, minReputation: 6800, contractYears: 2, perkLabel: '高額年俸・大型ボーナス型' },
  { id: 'sp_airways', name: 'Britannia Airways', sector: '航空', tier: 'top', baseAnnual: 15000, clBonus: 4500, titleBonus: 6000, relegationPenaltyPct: 40, minReputation: 6000, contractYears: 3, perkLabel: '3年長期安定契約' },
  { id: 'sp_sovereign_air', name: 'Sovereign Jet', sector: '国際航空', tier: 'top', baseAnnual: 16800, clBonus: 4800, titleBonus: 6500, relegationPenaltyPct: 42, minReputation: 6200, contractYears: 2, perkLabel: 'グローバル露出・高水準年額' },
  { id: 'sp_helios_semi', name: 'Helios Silicon', sector: '半導体', tier: 'top', baseAnnual: 15600, clBonus: 4600, titleBonus: 6200, relegationPenaltyPct: 38, minReputation: 5800, contractYears: 2, perkLabel: '次世代テック・高ボーナス型' },
  { id: 'sp_tech_core', name: 'Nexa Cloud Systems', sector: 'クラウドIT', tier: 'upper', baseAnnual: 10500, clBonus: 3500, titleBonus: 4500, relegationPenaltyPct: 35, minReputation: 4800, contractYears: 1, perkLabel: '1年短期・更新柔軟型' },
  { id: 'sp_stratos_ai', name: 'Stratos Robotics', sector: 'AI・ロボティクス', tier: 'upper', baseAnnual: 11800, clBonus: 3800, titleBonus: 5000, relegationPenaltyPct: 35, minReputation: 5000, contractYears: 2, perkLabel: '成長市場・成果連動型' },
  { id: 'sp_kronos_watch', name: 'Kronos Horology', sector: '高級時計', tier: 'upper', baseAnnual: 11200, clBonus: 3600, titleBonus: 4800, relegationPenaltyPct: 32, minReputation: 4600, contractYears: 3, perkLabel: 'ブランド価値重視・長期契約' },
  { id: 'sp_veridian_ev', name: 'Veridian Motors', sector: 'EV自動車', tier: 'upper', baseAnnual: 9800, clBonus: 3200, titleBonus: 4200, relegationPenaltyPct: 30, minReputation: 4200, contractYears: 2, perkLabel: '電動モビリティ・堅実契約' },
  { id: 'sp_motors', name: 'Veloce Motors UK', sector: '自動車', tier: 'mid', baseAnnual: 7500, clBonus: 2500, titleBonus: 3500, relegationPenaltyPct: 30, minReputation: 3800, contractYears: 2, perkLabel: '中堅安定バランス型' },
  { id: 'sp_energy', name: 'NorthSea Energy', sector: 'エネルギー', tier: 'mid', baseAnnual: 5500, clBonus: 2000, titleBonus: 2500, relegationPenaltyPct: 25, minReputation: 2800, contractYears: 2, perkLabel: '降格減額緩やか' },
  { id: 'sp_nordic_wind', name: 'Nordic Wind Power', sector: '再生可能エネルギー', tier: 'mid', baseAnnual: 6800, clBonus: 2200, titleBonus: 3100, relegationPenaltyPct: 22, minReputation: 3200, contractYears: 2, perkLabel: 'クリーン電力・安定年額' },
  { id: 'sp_celtic_brew', name: 'Highland Craft Co.', sector: '飲料・食品', tier: 'mid', baseAnnual: 6200, clBonus: 2100, titleBonus: 2800, relegationPenaltyPct: 20, minReputation: 2600, contractYears: 2, perkLabel: '国内ファン向けプロモーション' },
  { id: 'sp_local_bet', name: 'Albion Heritage Co.', sector: '地域産業', tier: 'lower', baseAnnual: 3200, clBonus: 1200, titleBonus: 1800, relegationPenaltyPct: 15, minReputation: 1000, contractYears: 1, perkLabel: '1年短期・地域密着型' },
  { id: 'sp_oakwood_build', name: 'Oakwood Homes', sector: '住宅建設', tier: 'lower', baseAnnual: 3800, clBonus: 1300, titleBonus: 1900, relegationPenaltyPct: 15, minReputation: 1000, contractYears: 2, perkLabel: '地域インフラ・安定2年' },
  { id: 'sp_thames_freight', name: 'Thames Freight', sector: '海運・物流', tier: 'lower', baseAnnual: 3500, clBonus: 1250, titleBonus: 1750, relegationPenaltyPct: 12, minReputation: 1000, contractYears: 1, perkLabel: '短期柔軟・降格耐性' },
  { id: 'sp_britannia_steel', name: 'Midland Foundry', sector: '鉄鋼・製造', tier: 'lower', baseAnnual: 2900, clBonus: 1100, titleBonus: 1600, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 2, perkLabel: '老舗製造業・堅実支援' }
];

// 袖スポンサー企業テンプレート（単位：£1K、全15社）
const SLEEVE_SPONSOR_TEMPLATES = [
  { id: 'slv_nova_tel', name: 'Nova Telecom', sector: '通信', tier: 'top', baseAnnual: 5800, clBonus: 1800, titleBonus: 2400, relegationPenaltyPct: 40, minReputation: 6600, contractYears: 2, perkLabel: '2年主力袖契約' },
  { id: 'slv_aether_play', name: 'Aether Interactive', sector: 'ゲーム', tier: 'top', baseAnnual: 5500, clBonus: 1750, titleBonus: 2300, relegationPenaltyPct: 38, minReputation: 6000, contractYears: 2, perkLabel: '若年層リーチ・高成果型' },
  { id: 'slv_orion_audio', name: 'Orion Acoustics', sector: 'オーディオ', tier: 'top', baseAnnual: 5200, clBonus: 1650, titleBonus: 2200, relegationPenaltyPct: 35, minReputation: 5600, contractYears: 2, perkLabel: 'プレミアム音響ブランド' },
  { id: 'slv_metro_pay', name: 'Metro Pay', sector: 'フィンテック', tier: 'upper', baseAnnual: 4600, clBonus: 1600, titleBonus: 2200, relegationPenaltyPct: 35, minReputation: 5200, contractYears: 1, perkLabel: '1年短期・高ボーナス型' },
  { id: 'slv_cobalt_sec', name: 'Cobalt Cyber', sector: 'セキュリティ', tier: 'upper', baseAnnual: 4300, clBonus: 1450, titleBonus: 1950, relegationPenaltyPct: 30, minReputation: 4600, contractYears: 2, perkLabel: 'ITセキュリティ・安定契約' },
  { id: 'slv_solaris_trav', name: 'Solaris Voyages', sector: '旅行・観光', tier: 'upper', baseAnnual: 3900, clBonus: 1300, titleBonus: 1800, relegationPenaltyPct: 28, minReputation: 4200, contractYears: 2, perkLabel: '欧州遠征タイアップ' },
  { id: 'slv_vanguard', name: 'Vanguard Sport', sector: 'スポーツ用品', tier: 'mid', baseAnnual: 3400, clBonus: 1100, titleBonus: 1600, relegationPenaltyPct: 30, minReputation: 4000, contractYears: 2, perkLabel: '安定2年契約' },
  { id: 'slv_sterling_log', name: 'Sterling Logistics', sector: '物流', tier: 'mid', baseAnnual: 2500, clBonus: 800, titleBonus: 1200, relegationPenaltyPct: 25, minReputation: 3000, contractYears: 2, perkLabel: '堅実バランス型' },
  { id: 'slv_vertex_tire', name: 'Vertex Tyres', sector: 'タイヤ・部品', tier: 'mid', baseAnnual: 2900, clBonus: 950, titleBonus: 1350, relegationPenaltyPct: 24, minReputation: 3200, contractYears: 2, perkLabel: 'モーター系安定契約' },
  { id: 'slv_prism_media', name: 'Prism Stream', sector: '動画配信', tier: 'mid', baseAnnual: 2700, clBonus: 900, titleBonus: 1300, relegationPenaltyPct: 22, minReputation: 2600, contractYears: 1, perkLabel: 'デジタル配信・短期更新' },
  { id: 'slv_harbor_brew', name: 'Harbor Brew Co.', sector: '飲料', tier: 'lower', baseAnnual: 1800, clBonus: 600, titleBonus: 900, relegationPenaltyPct: 20, minReputation: 1800, contractYears: 1, perkLabel: '1年短期契約' },
  { id: 'slv_crown_wear', name: 'Crown Wear', sector: 'アパレル', tier: 'lower', baseAnnual: 1100, clBonus: 400, titleBonus: 600, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '降格影響軽微・1年契約' },
  { id: 'slv_beacon_ins', name: 'Beacon Direct', sector: 'ダイレクト保険', tier: 'lower', baseAnnual: 1650, clBonus: 550, titleBonus: 800, relegationPenaltyPct: 15, minReputation: 1000, contractYears: 2, perkLabel: '堅実固定年額' },
  { id: 'slv_atlas_tools', name: 'Atlas Hardware', sector: '工具・資材', tier: 'lower', baseAnnual: 1450, clBonus: 480, titleBonus: 720, relegationPenaltyPct: 12, minReputation: 1000, contractYears: 2, perkLabel: '地域工業パートナー' },
  { id: 'slv_penny_express', name: 'RedLine Courier', sector: '宅配便', tier: 'lower', baseAnnual: 1300, clBonus: 420, titleBonus: 650, relegationPenaltyPct: 12, minReputation: 1000, contractYears: 1, perkLabel: '国内配送・1年短期' }
];

// 練習場パートナー企業テンプレート（単位：£1K、全14社）
const TRAINING_SPONSOR_TEMPLATES = [
  { id: 'trn_apex_bio', name: 'Apex BioLab', sector: 'スポーツ科学', tier: 'top', baseAnnual: 4200, clBonus: 1200, titleBonus: 1800, relegationPenaltyPct: 35, minReputation: 6400, contractYears: 2, perkLabel: '練習場ネーミング権' },
  { id: 'trn_helios_med', name: 'Helios Pharma', sector: '製薬・医療', tier: 'top', baseAnnual: 4000, clBonus: 1150, titleBonus: 1700, relegationPenaltyPct: 32, minReputation: 5800, contractYears: 3, perkLabel: 'メディカル連携・長期契約' },
  { id: 'trn_kinetix', name: 'Kinetix Tech', sector: 'データ解析', tier: 'upper', baseAnnual: 3300, clBonus: 1000, titleBonus: 1500, relegationPenaltyPct: 30, minReputation: 5000, contractYears: 1, perkLabel: '1年短期・更新柔軟型' },
  { id: 'trn_synapse_ai', name: 'Synapse Motion', sector: '動作解析', tier: 'upper', baseAnnual: 3100, clBonus: 950, titleBonus: 1400, relegationPenaltyPct: 28, minReputation: 4400, contractYears: 2, perkLabel: 'トラッキング技術提携' },
  { id: 'trn_cryo_peak', name: 'CryoPeak Recovery', sector: 'リカバリー機器', tier: 'upper', baseAnnual: 2850, clBonus: 900, titleBonus: 1300, relegationPenaltyPct: 26, minReputation: 4000, contractYears: 2, perkLabel: 'コンディショニング支援' },
  { id: 'trn_titan_nut', name: 'Titan Nutrition', sector: '栄養補助', tier: 'mid', baseAnnual: 2400, clBonus: 800, titleBonus: 1100, relegationPenaltyPct: 25, minReputation: 3800, contractYears: 2, perkLabel: '2年安定供給契約' },
  { id: 'trn_aegis_ins', name: 'Aegis Insurance', sector: '保険', tier: 'mid', baseAnnual: 1800, clBonus: 600, titleBonus: 800, relegationPenaltyPct: 20, minReputation: 2600, contractYears: 2, perkLabel: '堅実固定年額' },
  { id: 'trn_vital_water', name: 'Glacier Springs', sector: 'ミネラル飲料', tier: 'mid', baseAnnual: 2150, clBonus: 700, titleBonus: 1000, relegationPenaltyPct: 20, minReputation: 3000, contractYears: 2, perkLabel: '公式飲料サプライヤー' },
  { id: 'trn_form_fit', name: 'IronForm Gym', sector: 'フィットネス', tier: 'mid', baseAnnual: 1950, clBonus: 640, titleBonus: 920, relegationPenaltyPct: 18, minReputation: 2400, contractYears: 2, perkLabel: 'トレーニング設備提携' },
  { id: 'trn_pulse_hyd', name: 'Pulse Hydration', sector: '飲料', tier: 'lower', baseAnnual: 1300, clBonus: 400, titleBonus: 600, relegationPenaltyPct: 15, minReputation: 1600, contractYears: 1, perkLabel: '1年短期契約' },
  { id: 'trn_midland', name: 'Midland Print', sector: '地域メディア', tier: 'lower', baseAnnual: 850, clBonus: 250, titleBonus: 400, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '地域パートナー・1年' },
  { id: 'trn_green_turf', name: 'Albion Turf Care', sector: '芝生管理', tier: 'lower', baseAnnual: 1150, clBonus: 350, titleBonus: 520, relegationPenaltyPct: 12, minReputation: 1000, contractYears: 2, perkLabel: 'ピッチ整備パートナー' },
  { id: 'trn_shire_med', name: 'Shire Sports Clinic', sector: '整形外科', tier: 'lower', baseAnnual: 1050, clBonus: 320, titleBonus: 480, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 2, perkLabel: '地域医療サポート' },
  { id: 'trn_county_uni', name: 'Mercia College', sector: '教育機関', tier: 'lower', baseAnnual: 950, clBonus: 290, titleBonus: 440, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 2, perkLabel: 'アカデミー連携枠' }
];

// スタジアムパートナー企業テンプレート（単位：£1K、全14社）
const STADIUM_SPONSOR_TEMPLATES = [
  { id: 'std_arena_grp', name: 'Crown Arena Group', sector: '不動産', tier: 'top', baseAnnual: 5200, clBonus: 1400, titleBonus: 2000, relegationPenaltyPct: 30, minReputation: 6400, contractYears: 3, perkLabel: '3年長期・命名権契約' },
  { id: 'std_imperial_htl', name: 'Imperial Grand Hotels', sector: 'ホスピタリティ', tier: 'top', baseAnnual: 4900, clBonus: 1350, titleBonus: 1900, relegationPenaltyPct: 30, minReputation: 5800, contractYears: 3, perkLabel: 'VIPラウンジ提携・長期' },
  { id: 'std_skyline', name: 'Skyline Construction', sector: '建設', tier: 'upper', baseAnnual: 4000, clBonus: 1200, titleBonus: 1600, relegationPenaltyPct: 25, minReputation: 5000, contractYears: 2, perkLabel: '施設連携バランス型' },
  { id: 'std_lumina_led', name: 'Lumina Display', sector: '電子看板', tier: 'upper', baseAnnual: 3800, clBonus: 1150, titleBonus: 1550, relegationPenaltyPct: 25, minReputation: 4600, contractYears: 2, perkLabel: 'LED広告ボード提携' },
  { id: 'std_citadel_prop', name: 'Citadel Properties', sector: '都市開発', tier: 'upper', baseAnnual: 3500, clBonus: 1050, titleBonus: 1450, relegationPenaltyPct: 22, minReputation: 4200, contractYears: 3, perkLabel: '周辺再開発パートナー' },
  { id: 'std_transit', name: 'Albion Rail & Transit', sector: '交通', tier: 'mid', baseAnnual: 2900, clBonus: 800, titleBonus: 1200, relegationPenaltyPct: 20, minReputation: 3600, contractYears: 2, perkLabel: 'ホーム集客ブースト' },
  { id: 'std_royal_sec', name: 'Royal Guard Security', sector: '警備', tier: 'mid', baseAnnual: 2100, clBonus: 600, titleBonus: 900, relegationPenaltyPct: 15, minReputation: 2400, contractYears: 1, perkLabel: '1年短期・安定運営' },
  { id: 'std_metro_solar', name: 'SolarGrid UK', sector: '太陽光電力', tier: 'mid', baseAnnual: 2600, clBonus: 760, titleBonus: 1100, relegationPenaltyPct: 18, minReputation: 3000, contractYears: 2, perkLabel: 'スタジアム電力提携' },
  { id: 'std_crown_cater', name: 'Savory Stadium Foods', sector: '飲食・ケータリング', tier: 'mid', baseAnnual: 2350, clBonus: 680, titleBonus: 980, relegationPenaltyPct: 16, minReputation: 2600, contractYears: 2, perkLabel: '場内売店タイアップ' },
  { id: 'std_thames_est', name: 'Thames Estates', sector: '商業開発', tier: 'lower', baseAnnual: 1400, clBonus: 400, titleBonus: 600, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '地域商業連携' },
  { id: 'std_civic_bus', name: 'County Coach Lines', sector: '地域バス', tier: 'lower', baseAnnual: 1300, clBonus: 380, titleBonus: 550, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 2, perkLabel: '観戦アクセス支援' },
  { id: 'std_heritage_ale', name: 'Old Mill Brewery', sector: '地ビール', tier: 'lower', baseAnnual: 1500, clBonus: 420, titleBonus: 620, relegationPenaltyPct: 12, minReputation: 1000, contractYears: 2, perkLabel: 'ホームコンコース提携' },
  { id: 'std_north_elec', name: 'Pennine Electric', sector: '電気設備', tier: 'lower', baseAnnual: 1200, clBonus: 350, titleBonus: 520, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '照明設備パートナー' },
  { id: 'std_harbor_park', name: 'Civic Park Solutions', sector: '施設管理', tier: 'lower', baseAnnual: 1150, clBonus: 340, titleBonus: 500, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: 'スタジアム運営支援' }
];

// 公式パートナー企業テンプレート（複数選択枠用：最大2社契約可、全16社）
const OFFICIAL_PARTNER_TEMPLATES = [
  { id: 'prt_zenith_cap', name: 'Zenith Capital', sector: '投資', style: 'signing', perkLabel: '契約時即金・1年短期' },
  { id: 'prt_velox_bev', name: 'Velox Energy Drink', sector: '飲料', style: 'match', perkLabel: 'ホーム入場・グッズ収入+4%' },
  { id: 'prt_aurora_tech', name: 'Aurora Analytics', sector: 'AI解析', style: 'bonus', perkLabel: '成果ボーナス特化' },
  { id: 'prt_harbor_bank', name: 'Harbor Trust Bank', sector: '銀行', style: 'stable', perkLabel: '固定年額高め・2年長期安定' },
  { id: 'prt_meridian_air', name: 'Meridian Mobility', sector: 'モビリティ', style: 'balanced', perkLabel: '即金＋安定年額バランス' },
  { id: 'prt_solstice_coffee', name: 'Solstice Roasters', sector: 'コーヒー', style: 'match', perkLabel: 'スタジアム飲食連携' },
  { id: 'prt_vortex_gaming', name: 'Vortex Esports', sector: 'デジタル娯楽', style: 'bonus', perkLabel: '若手ファン層・成果連動' },
  { id: 'prt_britannia_tailor', name: 'Savile Suit Co.', sector: '紳士服', style: 'stable', perkLabel: '公式スーツ提供・安定契約' },
  { id: 'prt_nord_audio', name: 'Fjord Sound', sector: 'ヘッドホン', style: 'signing', perkLabel: '契約時即金・短期プロモ' },
  { id: 'prt_atlas_travel', name: 'Atlas Charter', sector: 'チャーター便', style: 'balanced', perkLabel: '遠征支援・バランス型' },
  { id: 'prt_emerald_fin', name: 'Emerald Wealth', sector: '資産運用', style: 'signing', perkLabel: '大型前払い・1年更新' },
  { id: 'prt_titan_auto', name: 'Kestrel Automotive', sector: '商用車', style: 'stable', perkLabel: '公式車両パートナー・長期' },
  { id: 'prt_cinder_watch', name: 'Cinder Timepieces', sector: '腕時計', style: 'bonus', perkLabel: 'タイトル連動プレミアム' },
  { id: 'prt_lumen_opt', name: 'Lumen Optics', sector: 'カメラ・光学', style: 'balanced', perkLabel: '公式撮影機器・バランス型' },
  { id: 'prt_albion_press', name: 'Albion Chronicle', sector: 'スポーツ紙', style: 'match', perkLabel: '地元紙タイアップ' },
  { id: 'prt_crest_health', name: 'Crest Wellness', sector: 'ヘルスケア', style: 'stable', perkLabel: '健康食品・安定年額' }
];

const SPONSOR_SLOT_META = {
  chest: { key: 'chest', label: '胸スポンサー', shortLabel: '胸', desc: 'ユニフォーム前面メイン枠（1社選択）', maxPick: 1, scale: 1.0 },
  sleeve: { key: 'sleeve', label: '袖スポンサー', shortLabel: '袖', desc: 'ユニフォーム袖枠（1社選択）', maxPick: 1, scale: 0.32 },
  training: { key: 'training', label: '練習場', shortLabel: '練習場', desc: 'トレーニング施設枠（1社選択）', maxPick: 1, scale: 0.25 },
  stadium: { key: 'stadium', label: 'スタジアム', shortLabel: 'スタジアム', desc: 'マッチデー・スタジアム枠（1社選択）', maxPick: 1, scale: 0.28 },
  partners: { key: 'partners', label: '公式パートナー', shortLabel: 'パートナー', desc: '複数契約枠（最大2社まで組み合わせ可能）', maxPick: 2, scale: 0.16 }
};

function getSponsorSlotTemplates(slotKey) {
  if (slotKey === 'sleeve') return SLEEVE_SPONSOR_TEMPLATES;
  if (slotKey === 'training') return TRAINING_SPONSOR_TEMPLATES;
  if (slotKey === 'stadium') return STADIUM_SPONSOR_TEMPLATES;
  if (slotKey === 'partners') return OFFICIAL_PARTNER_TEMPLATES;
  return SPONSOR_TEMPLATES;
}

// 代表チーム戦力・招集基準マスタ（代表ウィーク用）
const NATIONAL_TEAM_STRENGTHS = {
  England: 84, France: 86, Spain: 85, Germany: 83, Brazil: 85,
  Argentina: 86, Portugal: 84, Italy: 82, Netherlands: 82, Belgium: 80,
  Japan: 78, Croatia: 80, Uruguay: 80, Colombia: 79, Denmark: 78,
  Scotland: 76, Wales: 75, Ireland: 73, Austria: 77, Switzerland: 79,
  Norway: 77, Sweden: 76, Turkey: 77, Greece: 75, Ukraine: 77,
  Poland: 76, Czechia: 75, Serbia: 76, Hungary: 75, Romania: 73,
  Bulgaria: 69, Slovakia: 73, Slovenia: 74, Cyprus: 65, Azerbaijan: 65,
  Israel: 71, Iceland: 71, Finland: 71, Ecuador: 77, Chile: 75,
  Nigeria: 77, Senegal: 78, Morocco: 80, IvoryCoast: 77, Ghana: 74,
  Egypt: 76, Cameroon: 75, SouthKorea: 77, Australia: 74, USA: 76,
  Mexico: 76, Canada: 75
};

// PSR（収益性と持続可能性に関する規則）許容赤字上限（3シーズン累積：£105.0M = 105000 £K）
const PSR_MAX_3YR_DEFICIT = -105000;

// プレミアリーグ準拠：25人シニア登録ルール＆ホームグロウン（HG）／外国籍枠ルール
// EU/EEA 圏国籍一覧（スペイン等の EU外外国人枠判定用）
const EU_EEA_NATIONALITIES = new Set([
  'Spain', 'France', 'Germany', 'Italy', 'Netherlands', 'Portugal', 'Belgium', 'Croatia',
  'Austria', 'Switzerland', 'Denmark', 'Norway', 'Sweden', 'Greece', 'Poland', 'Czechia',
  'Hungary', 'Romania', 'Bulgaria', 'Slovakia', 'Slovenia', 'Cyprus', 'Iceland', 'Finland', 'Ireland'
]);
function isEuNationality(nat) {
  return Boolean(nat && EU_EEA_NATIONALITIES.has(String(nat)));
}
if (typeof window !== 'undefined') {
  window.EU_EEA_NATIONALITIES = EU_EEA_NATIONALITIES;
  window.isEuNationality = isEuNationality;
}

const SQUAD_NATIONALITY_RULES = {
  HOME_NATIONALITY: 'England',
  ESP_MAX_NON_EU_SLOTS: 3,
  MAX_SENIOR_SQUAD: 25,       // 22歳以上シニア選手の登録上限
  MIN_HOMEGROWN_TARGET: 8,    // 推奨HG最低人数
  MAX_NON_HG_SLOTS: 17,       // 22歳以上の非HG（外国籍）登録上限
  U21_EXEMPT_MAX_AGE: 21,     // 21歳以下は25人枠・非HG枠から免除
  BASE_BENCH_LIMIT: 9,        // 通常公式戦ベンチ入り上限
  MIN_BENCH_LIMIT: 3,         // ペナルティ時最低保証ベンチ枠
  D1_HOME_RATIO: 0.48,        // 1部初期スカッドの自国籍比率
  D1_MIN_HOME_COUNT: 10,      // 1部初期27名中の最低自国籍数
  D2_HOME_RATIO: 0.75,        // 2部初期スカッドの自国籍比率
  D2_MIN_HOME_COUNT: 16,      // 2部初期27名中の最低自国籍数
  YOUTH_HOME_RATIO: 0.80,     // ユース生成時の自国籍比率
  MARKET_HOME_RATIO: 0.35     // フリー市場の自国籍比率
};

// 欧州クラブ国コード・日本語国名 → 選手国籍マッピング（全32クラブ国コード対応）
const COUNTRY_CODE_TO_NATIONALITY = {
  ENG: 'England', SCO: 'Scotland', WAL: 'Wales', IRL: 'Ireland',
  ESP: 'Spain', ITA: 'Italy', GER: 'Germany', FRA: 'France',
  POR: 'Portugal', NED: 'Netherlands', BEL: 'Belgium', CRO: 'Croatia',
  AUT: 'Austria', SUI: 'Switzerland', DEN: 'Denmark', NOR: 'Norway',
  SWE: 'Sweden', TUR: 'Turkey', GRE: 'Greece', UKR: 'Ukraine',
  POL: 'Poland', CZE: 'Czechia', SRB: 'Serbia', HUN: 'Hungary',
  ROU: 'Romania', BUL: 'Bulgaria', SVK: 'Slovakia', SVN: 'Slovenia',
  CYP: 'Cyprus', AZE: 'Azerbaijan', ISR: 'Israel', ISL: 'Iceland',
  FIN: 'Finland', BRA: 'Brazil', ARG: 'Argentina', URU: 'Uruguay',
  COL: 'Colombia', ECU: 'Ecuador', CHI: 'Chile', NGA: 'Nigeria',
  SEN: 'Senegal', MAR: 'Morocco', CIV: 'IvoryCoast', GHA: 'Ghana',
  EGY: 'Egypt', CMR: 'Cameroon', JPN: 'Japan', KOR: 'SouthKorea',
  AUS: 'Australia', USA: 'USA', MEX: 'Mexico', CAN: 'Canada',
  'イングランド': 'England', 'スペイン': 'Spain', 'イタリア': 'Italy',
  'ドイツ': 'Germany', 'フランス': 'France'
};

// 現実の外国籍選手供給比率に近いデフォルト重み（主にイングランド1部/グローバル市場基準）
const NATIONALITY_DEFAULT_WEIGHTS = {
  England: 28,
  Brazil: 11, France: 11, Spain: 9, Portugal: 8, Netherlands: 7, Argentina: 7,
  Scotland: 6, Ireland: 6, Wales: 5, Germany: 5, Belgium: 5, Denmark: 5,
  Italy: 4, Norway: 4, Sweden: 4, Nigeria: 4, Morocco: 3.5, Senegal: 3.5,
  IvoryCoast: 3, Ghana: 3, Colombia: 3, Uruguay: 3, USA: 3,
  Croatia: 2.5, Switzerland: 2.5, Austria: 2.5, Poland: 2.5, Ukraine: 2,
  Cameroon: 2, Ecuador: 2, Japan: 2, SouthKorea: 2, Australia: 2, Canada: 2, Mexico: 2,
  Serbia: 2, Turkey: 1.5, Greece: 1.5, Czechia: 1.5, Hungary: 1.5, Egypt: 1.5, Chile: 1.5,
  Romania: 1, Slovakia: 1, Slovenia: 1, Finland: 1, Iceland: 1, Israel: 1, Bulgaria: 0.8,
  Cyprus: 0.4, Azerbaijan: 0.4
};

// リーグ・国別の自国比率および外国籍地域の現実的傾向プロファイル
const LEAGUE_NATIONALITY_PROFILES = {
  ENG: {
    homeRatio: 0.48,
    foreignBoosts: { Scotland: 1.4, Ireland: 1.4, Wales: 1.5, Brazil: 1.2, France: 1.2, Portugal: 1.15, Netherlands: 1.15 }
  },
  ENG_D2: {
    homeRatio: 0.75,
    foreignBoosts: { Scotland: 2.4, Ireland: 2.5, Wales: 2.4, Australia: 1.8, USA: 1.5, Canada: 1.5, Netherlands: 1.3, Denmark: 1.3, Sweden: 1.2, Norway: 1.2, France: 1.1 }
  },
  Spain: {
    homeRatio: 0.62,
    foreignBoosts: { Argentina: 2.4, Brazil: 2.0, Uruguay: 2.4, Colombia: 2.0, France: 1.6, Portugal: 1.6, Morocco: 1.6, Chile: 1.5, Ecuador: 1.4, Mexico: 1.4, Belgium: 1.2, Croatia: 1.2, Serbia: 1.2, Japan: 1.1 }
  },
  Italy: {
    homeRatio: 0.56,
    foreignBoosts: { Argentina: 2.2, Brazil: 1.8, France: 1.6, Netherlands: 1.5, Croatia: 1.6, Serbia: 1.8, Poland: 1.6, Switzerland: 1.5, Belgium: 1.4, Spain: 1.3, Portugal: 1.3, Nigeria: 1.4, Morocco: 1.3, Denmark: 1.3, Norway: 1.3, Uruguay: 1.4, Colombia: 1.4 }
  },
  Germany: {
    homeRatio: 0.56,
    foreignBoosts: { Austria: 2.6, Switzerland: 2.4, France: 1.6, Netherlands: 1.6, Turkey: 2.0, Poland: 1.6, Croatia: 1.6, Denmark: 1.6, Belgium: 1.4, Norway: 1.4, Sweden: 1.3, Czechia: 1.5, Hungary: 1.6, USA: 1.6, Japan: 1.7, SouthKorea: 1.4 }
  },
  France: {
    homeRatio: 0.58,
    foreignBoosts: { Morocco: 2.5, Senegal: 2.5, IvoryCoast: 2.5, Cameroon: 2.2, Brazil: 1.7, Portugal: 1.6, Belgium: 1.6, Spain: 1.3, Argentina: 1.4, Switzerland: 1.4, Netherlands: 1.2, Nigeria: 1.4, Ghana: 1.4, Japan: 1.2 }
  },
  Portugal: {
    homeRatio: 0.60,
    foreignBoosts: { Brazil: 3.6, Argentina: 1.6, Uruguay: 1.6, Colombia: 1.6, Spain: 1.8, France: 1.2, Japan: 1.5, SouthKorea: 1.2, Nigeria: 1.3, Ghana: 1.3 }
  },
  Netherlands: {
    homeRatio: 0.64,
    foreignBoosts: { Belgium: 2.2, Germany: 1.6, Denmark: 1.8, Sweden: 1.6, Norway: 1.6, Brazil: 1.5, Morocco: 1.8, USA: 1.5, Mexico: 1.4, Japan: 1.4, Croatia: 1.2 }
  },
  Belgium: {
    homeRatio: 0.60,
    foreignBoosts: { France: 2.0, Netherlands: 2.0, Morocco: 1.8, Senegal: 1.6, IvoryCoast: 1.6, Nigeria: 1.5, Ghana: 1.4, Japan: 1.6, Denmark: 1.4, Norway: 1.3, Ecuador: 1.4 }
  },
  Scotland: {
    homeRatio: 0.64,
    foreignBoosts: { England: 3.5, Ireland: 2.5, Wales: 1.8, Australia: 1.8, Japan: 1.6, Netherlands: 1.4, Norway: 1.4, Sweden: 1.4, USA: 1.4, Canada: 1.3, Portugal: 1.2, Croatia: 1.2 }
  },
  Turkey: {
    homeRatio: 0.62,
    foreignBoosts: { Brazil: 2.0, Argentina: 1.5, Germany: 1.8, Netherlands: 1.5, France: 1.4, Portugal: 1.5, Serbia: 1.6, Croatia: 1.5, Nigeria: 1.7, Senegal: 1.6, Ghana: 1.5, Morocco: 1.5, Poland: 1.4 }
  },
  Austria: { homeRatio: 0.66, foreignBoosts: { Germany: 2.5, Switzerland: 1.8, Croatia: 1.8, Serbia: 1.8, Slovenia: 1.6, Hungary: 1.6, Poland: 1.4, Denmark: 1.3, IvoryCoast: 1.3 } },
  Switzerland: { homeRatio: 0.64, foreignBoosts: { France: 1.8, Germany: 1.8, Italy: 1.6, Serbia: 1.6, Croatia: 1.5, IvoryCoast: 1.4, Senegal: 1.3, Brazil: 1.3 } },
  Denmark: { homeRatio: 0.68, foreignBoosts: { Sweden: 2.4, Norway: 2.4, Iceland: 2.0, Finland: 1.6, Germany: 1.4, Netherlands: 1.4, Nigeria: 1.6, Ghana: 1.4 } },
  Norway: { homeRatio: 0.72, foreignBoosts: { Sweden: 2.4, Denmark: 2.4, Iceland: 2.0, Finland: 1.5, Nigeria: 1.5, Ghana: 1.4, IvoryCoast: 1.3 } },
  Sweden: { homeRatio: 0.70, foreignBoosts: { Denmark: 2.4, Norway: 2.4, Finland: 2.0, Iceland: 1.8, Nigeria: 1.5, Ghana: 1.4, Serbia: 1.3 } },
  Greece: { homeRatio: 0.62, foreignBoosts: { Brazil: 1.8, Argentina: 1.7, Spain: 1.8, Portugal: 1.7, Serbia: 1.8, Croatia: 1.5, France: 1.3, Cyprus: 2.0, Nigeria: 1.3 } },
  Ukraine: { homeRatio: 0.76, foreignBoosts: { Brazil: 2.8, Croatia: 1.5, Poland: 1.5, Georgia: 1.0, Nigeria: 1.3, Israel: 1.3 } },
  Poland: { homeRatio: 0.70, foreignBoosts: { Slovakia: 2.0, Czechia: 2.0, Ukraine: 1.8, Spain: 1.6, Portugal: 1.5, Germany: 1.4, Serbia: 1.4, Croatia: 1.4 } },
  Czechia: { homeRatio: 0.74, foreignBoosts: { Slovakia: 3.0, Poland: 1.6, Serbia: 1.5, Croatia: 1.4, Nigeria: 1.5, IvoryCoast: 1.4, Ukraine: 1.4 } },
  Serbia: { homeRatio: 0.74, foreignBoosts: { Croatia: 1.5, Slovenia: 1.5, Hungary: 1.3, Brazil: 1.6, Ghana: 1.5, Nigeria: 1.5, SouthKorea: 1.3 } },
  Croatia: { homeRatio: 0.72, foreignBoosts: { Slovenia: 2.0, Serbia: 1.6, Austria: 1.4, Brazil: 1.5, Nigeria: 1.4, Japan: 1.3 } },
  Hungary: { homeRatio: 0.70, foreignBoosts: { Serbia: 1.8, Slovakia: 1.8, Romania: 1.6, Croatia: 1.6, Brazil: 1.6, Ukraine: 1.5, Nigeria: 1.4 } },
  Romania: { homeRatio: 0.72, foreignBoosts: { Bulgaria: 1.6, Hungary: 1.5, Serbia: 1.6, Italy: 1.4, Spain: 1.4, Portugal: 1.4, Brazil: 1.5, IvoryCoast: 1.3 } },
  Bulgaria: { homeRatio: 0.70, foreignBoosts: { Brazil: 2.5, Serbia: 1.8, Romania: 1.6, Greece: 1.5, Netherlands: 1.3, Nigeria: 1.3 } },
  Slovakia: { homeRatio: 0.72, foreignBoosts: { Czechia: 2.8, Poland: 1.8, Hungary: 1.6, Serbia: 1.6, Croatia: 1.4, Nigeria: 1.3 } },
  Slovenia: { homeRatio: 0.72, foreignBoosts: { Croatia: 2.6, Serbia: 2.0, Austria: 1.6, Italy: 1.4, Brazil: 1.3 } },
  Cyprus: { homeRatio: 0.56, foreignBoosts: { Greece: 3.5, Brazil: 2.0, Portugal: 2.0, Spain: 1.8, Serbia: 1.6, Argentina: 1.5, France: 1.3 } },
  Azerbaijan: { homeRatio: 0.68, foreignBoosts: { Turkey: 2.2, Brazil: 2.0, Serbia: 1.6, Croatia: 1.5, France: 1.3, Colombia: 1.4, Morocco: 1.3 } },
  Israel: { homeRatio: 0.74, foreignBoosts: { Brazil: 1.8, Serbia: 1.6, Croatia: 1.5, Nigeria: 1.6, Ghana: 1.4, France: 1.3, Spain: 1.3 } },
  Ireland: { homeRatio: 0.78, foreignBoosts: { England: 3.5, Scotland: 2.2, Wales: 1.8, Nigeria: 1.3 } },
  Iceland: { homeRatio: 0.80, foreignBoosts: { Denmark: 2.4, Norway: 2.0, Sweden: 2.0, England: 1.5, Finland: 1.4 } },
  Finland: { homeRatio: 0.76, foreignBoosts: { Sweden: 2.4, Norway: 1.8, Denmark: 1.8, Nigeria: 1.4, Ghana: 1.3, Brazil: 1.3 } }
};

// ユーススカウト派遣先地域定義
const YOUTH_SCOUT_REGIONS = {
  england: {
    id: 'england',
    name: 'イングランド国内',
    cost: 400,
    days: 14,
    nationalities: ['England'],
    homeProb: 0.90,
    potentialBonus: 0,
    desc: 'HG枠の確保に最適。コストが安く短期間で堅実な国内有望株を発掘。'
  },
  uk_ireland: {
    id: 'uk_ireland',
    name: '英国・アイルランド',
    cost: 500,
    days: 16,
    nationalities: ['Scotland', 'Wales', 'Ireland'],
    homeProb: 0.70,
    potentialBonus: 1,
    desc: '闘志とフィジカルに優れた英国圏の原石をバランス良く発掘。'
  },
  iberia: {
    id: 'iberia',
    name: 'イベリア半島 (ESP/POR)',
    cost: 850,
    days: 21,
    nationalities: ['Spain', 'Portugal'],
    homeProb: 0.12,
    potentialBonus: 2,
    desc: '技術と戦術眼に優れた技巧派MF/WGの発掘率が高い。'
  },
  italy: {
    id: 'italy',
    name: 'イタリア (ITA)',
    cost: 800,
    days: 20,
    nationalities: ['Italy'],
    homeProb: 0.10,
    potentialBonus: 2,
    desc: '戦術理解と守備組織力に優れたCB・GK・レジスタを発掘。'
  },
  central_europe: {
    id: 'central_europe',
    name: '中欧 (GER/FRA/NED/BEL)',
    cost: 900,
    days: 21,
    nationalities: ['Germany', 'France', 'Netherlands', 'Belgium', 'Switzerland', 'Austria'],
    homeProb: 0.08,
    potentialBonus: 2,
    desc: '欧州主要育成国から完成度の高い万能タレントを発掘。'
  },
  nordic: {
    id: 'nordic',
    name: '北欧 (DEN/NOR/SWE)',
    cost: 700,
    days: 19,
    nationalities: ['Denmark', 'Norway', 'Sweden', 'Finland', 'Iceland'],
    homeProb: 0.12,
    potentialBonus: 2,
    desc: 'サイズと走力・規律を兼ね備えた堅実な大型選手を発掘。'
  },
  eastern_europe: {
    id: 'eastern_europe',
    name: '東欧・バルカン (CRO/SRB/POL)',
    cost: 750,
    days: 20,
    nationalities: ['Croatia', 'Serbia', 'Poland', 'CzechRepublic', 'Ukraine', 'Hungary'],
    homeProb: 0.08,
    potentialBonus: 2,
    desc: '強靭なメンタリティと技巧を併せ持つ中盤・ストライカーの宝庫。'
  },
  south_america: {
    id: 'south_america',
    name: '南米 (BRA/ARG/URU/COL)',
    cost: 1200,
    days: 28,
    nationalities: ['Brazil', 'Argentina', 'Uruguay', 'Colombia', 'Ecuador', 'Chile'],
    homeProb: 0.05,
    potentialBonus: 4,
    desc: '費用と日数は掛かるが、最高ランク（S/A）の天才アタッカー発掘率が最も高い。'
  },
  africa: {
    id: 'africa',
    name: 'アフリカ (NGA/SEN/MAR/CIV)',
    cost: 850,
    days: 24,
    nationalities: ['Nigeria', 'Senegal', 'Morocco', 'IvoryCoast', 'Ghana', 'Egypt', 'Cameroon'],
    homeProb: 0.05,
    potentialBonus: 3,
    desc: '爆発的なスピードと身体能力を備えた規格外の原石を発掘。'
  },
  east_asia: {
    id: 'east_asia',
    name: '東アジア (JPN/KOR)',
    cost: 800,
    days: 24,
    nationalities: ['Japan', 'SouthKorea'],
    homeProb: 0.05,
    potentialBonus: 2,
    desc: '献身性と敏捷性、高いテクニックを誇る俊敏なMF/WGを発掘。'
  },
  north_america: {
    id: 'north_america',
    name: '北中米 (USA/MEX/CAN)',
    cost: 750,
    days: 22,
    nationalities: ['USA', 'Mexico', 'Canada'],
    homeProb: 0.06,
    potentialBonus: 2,
    desc: '機動力とアスリート能力に秀でた若手タレントを発掘。'
  }
};

// ==========================================================================
// 秘書役データベース（3名から選択・変更可能）
// ==========================================================================
const SECRETARIES_DATABASE = [
  {
    id: 'sec_claire',
    name: 'C. Bennett',
    fullName: 'Claire Bennett',
    nationality: 'England',
    age: 27,
    roleLabel: 'チーフセクレタリー',
    specialty: '財務・日程管理',
    tone: 'polite',
    kitColors: ['#1e293b', '#38bdf8'],
    bio: 'クラブの財務管理とスケジュール調整を統括するチーフ秘書。的確な状況整理でGMの意思決定を支える。',
    avatarData: {
      skinColor: 'fair',
      hairStyle: 'long',
      hairColor: 'blond',
      facialHair: 'none',
      accessories: 'glasses',
      eyeVariant: 2,
      isFemale: true
    }
  },
  {
    id: 'sec_elena',
    name: 'E. Silva',
    fullName: 'Elena Silva',
    nationality: 'Spain',
    age: 25,
    roleLabel: 'オペレーション秘書',
    specialty: '現場・移籍連携',
    tone: 'active',
    kitColors: ['#27272a', '#2ecc71'],
    bio: '現場スタッフやスカウト部門とのパイプ役に長けた実務派秘書。移籍市場や編成の動きを迅速に届ける。',
    avatarData: {
      skinColor: 'tan',
      hairStyle: 'centerpart',
      hairColor: 'brown',
      facialHair: 'none',
      accessories: 'none',
      eyeVariant: 0,
      isFemale: true
    }
  },
  {
    id: 'sec_arthur',
    name: 'A. Miles',
    fullName: 'Arthur Miles',
    nationality: 'England',
    age: 38,
    roleLabel: 'エグゼクティブ補佐官',
    specialty: '理事会・戦力分析',
    tone: 'calm',
    kitColors: ['#1f242d', '#f59e0b'],
    bio: '欧州クラブでフロント実務を歴任したベテラン補佐官。理事会対応と中長期の編成戦略に精通する。',
    avatarData: {
      skinColor: 'fair',
      hairStyle: 'short',
      hairColor: 'grey',
      facialHair: 'none',
      accessories: 'glasses',
      eyeVariant: 1,
      isFemale: false
    }
  }
];

// ==========================================================================
// ダービーマッチ・因縁カード定義 & SNSアカウント辞書
// ==========================================================================
// ==========================================================================
// 国別リーグ構成メタデータ（他リーグ展開用：ENG / ESP）
// ==========================================================================
const COUNTRY_LEAGUE_CONFIGS = {
  ENG: {
    country: 'ENG',
    name: 'イングランド',
    currencySymbol: '£',
    divisions: ['d1', 'd2', 'd3', 'd4'],
    divisionMeta: {
      d1: { code: 'ENG-D1', name: 'イングランド1部', clubs: 20, rounds: 38 },
      d2: { code: 'ENG-D2', name: 'イングランド2部', clubs: 24, rounds: 46 },
      d3: { code: 'ENG-D3', name: 'イングランド3部', clubs: 24, rounds: 46 },
      d4: { code: 'ENG-D4', name: 'イングランド4部', clubs: 24, rounds: 46 }
    },
    hasLeagueCup: true,
    hasEft: true,
    hasWinterBreak: false,
    winterBreakStart: null,
    winterBreakEnd: null,
    domesticCupCode: 'E-CUP',
    domesticCupName: 'イングランド・カップ',
    domesticCupEnName: 'ENGLAND CUP',
    registrationRule: 'hg',
    maxForeignSlots: 17,
    relegationPlayoff: false,
    euroSlots: { ectLeague: 4, epcTotal: 2, epcFromCup: true, ecsFromLeagueCup: true }
  },
  ESP: {
    country: 'ESP',
    name: 'スペイン',
    currencySymbol: '€',
    divisions: ['d1', 'd2'],
    divisionMeta: {
      d1: { code: 'ESP-D1', name: 'スペイン1部', clubs: 20, rounds: 38 },
      d2: { code: 'ESP-D2', name: 'スペイン2部', clubs: 22, rounds: 42 }
    },
    hasLeagueCup: false,
    hasEft: false,
    hasWinterBreak: true,
    winterBreakStart: [12, 23],
    winterBreakEnd: [1, 1],
    domesticCupCode: 'S-CUP',
    domesticCupName: 'スペイン・カップ',
    domesticCupEnName: 'SPAIN CUP',
    registrationRule: 'non_eu',
    maxForeignSlots: 3,
    relegationPlayoff: false,
    euroSlots: { ectLeague: 4, epcTotal: 2, epcFromCup: true, ecsFromLeagueCup: false }
  },
  ITA: {
    country: 'ITA',
    name: 'イタリア',
    currencySymbol: '€',
    divisions: ['d1', 'd2'],
    divisionMeta: {
      d1: { code: 'ITA-D1', name: 'イタリア1部', clubs: 20, rounds: 38 },
      d2: { code: 'ITA-D2', name: 'イタリア2部', clubs: 20, rounds: 38 }
    },
    hasLeagueCup: false,
    hasEft: false,
    hasWinterBreak: true,
    winterBreakStart: [12, 23],
    winterBreakEnd: [1, 1],
    domesticCupCode: 'I-CUP',
    domesticCupName: 'イタリア・カップ',
    domesticCupEnName: 'ITALIA CUP',
    registrationRule: 'non_eu',
    maxForeignSlots: 3,
    relegationPlayoff: false,
    euroSlots: { ectLeague: 4, epcTotal: 2, epcFromCup: true, ecsFromLeagueCup: false }
  },
  GER: {
    country: 'GER',
    name: 'ドイツ',
    currencySymbol: '€',
    divisions: ['d1', 'd2'],
    divisionMeta: {
      d1: { code: 'GER-D1', name: 'ドイツ1部', clubs: 18, rounds: 34 },
      d2: { code: 'GER-D2', name: 'ドイツ2部', clubs: 18, rounds: 34 }
    },
    hasLeagueCup: false,
    hasEft: false,
    hasWinterBreak: true,
    winterBreakStart: [12, 22],
    winterBreakEnd: [1, 8],
    domesticCupCode: 'G-CUP',
    domesticCupName: 'ドイツ・カップ',
    domesticCupEnName: 'GERMANY CUP',
    registrationRule: 'open',
    maxForeignSlots: null,
    relegationPlayoff: true,
    euroSlots: { ectLeague: 4, epcTotal: 2, epcFromCup: true, ecsFromLeagueCup: false }
  },
  FRA: {
    country: 'FRA',
    name: 'フランス',
    currencySymbol: '€',
    divisions: ['d1', 'd2'],
    divisionMeta: {
      d1: { code: 'FRA-D1', name: 'フランス1部', clubs: 18, rounds: 34 },
      d2: { code: 'FRA-D2', name: 'フランス2部', clubs: 18, rounds: 34 }
    },
    hasLeagueCup: false,
    hasEft: false,
    hasWinterBreak: true,
    winterBreakStart: [12, 23],
    winterBreakEnd: [1, 1],
    domesticCupCode: 'F-CUP',
    domesticCupName: 'フランス・カップ',
    domesticCupEnName: 'FRANCE CUP',
    registrationRule: 'non_eu',
    maxForeignSlots: 4,
    relegationPlayoff: true,
    euroSlots: { ectLeague: 4, epcTotal: 2, epcFromCup: true, ecsFromLeagueCup: false }
  }
};

function getActiveCountry() {
  if (typeof gameState !== 'undefined' && gameState && gameState.activeCountry && COUNTRY_LEAGUE_CONFIGS[gameState.activeCountry]) {
    return gameState.activeCountry;
  }
  return 'ENG';
}

function getCountryLeagueConfig(countryCode = null) {
  const code = String(countryCode || getActiveCountry() || 'ENG').toUpperCase();
  return COUNTRY_LEAGUE_CONFIGS[code] || COUNTRY_LEAGUE_CONFIGS.ENG;
}

function getActiveHomeNationality(countryCode = null) {
  const code = String(countryCode || getActiveCountry() || 'ENG').toUpperCase();
  const map = { ENG: 'England', ESP: 'Spain', ITA: 'Italy', GER: 'Germany', FRA: 'France' };
  return map[code] || 'England';
}

function getYouthScoutRegionDef(regionId, countryCode = null) {
  if (typeof YOUTH_SCOUT_REGIONS === 'undefined' || !YOUTH_SCOUT_REGIONS) return null;
  const base = YOUTH_SCOUT_REGIONS[regionId];
  if (!base) return null;
  const cc = String(countryCode || getActiveCountry() || 'ENG').toUpperCase();
  if (regionId === 'england' && cc !== 'ENG') {
    const domesticScoutMap = {
      ESP: { name: 'スペイン国内', nationalities: ['Spain'], desc: 'EU圏内の国内有望株を発掘。コストが安く短期間で堅実な補強に最適。' },
      ITA: { name: 'イタリア国内', nationalities: ['Italy'], desc: 'EU圏内の国内有望株を発掘。戦術理解度の高い逸材を低コストで発掘。' },
      GER: { name: 'ドイツ国内', nationalities: ['Germany'], desc: '国内アカデミー網から規律と走力に優れた有望株を低コストで発掘。' },
      FRA: { name: 'フランス国内', nationalities: ['France'], desc: '身体能力と技術に優れた国内の逸材を低コスト・短期間で発掘。' }
    };
    if (domesticScoutMap[cc]) {
      return { ...base, ...domesticScoutMap[cc] };
    }
  }
  return base;
}

function getYouthScoutRegionsList(countryCode = null) {
  if (typeof YOUTH_SCOUT_REGIONS === 'undefined' || !YOUTH_SCOUT_REGIONS) return [];
  return Object.keys(YOUTH_SCOUT_REGIONS).map(id => getYouthScoutRegionDef(id, countryCode)).filter(Boolean);
}
function estimateCountryClubInitialEconomy(countryCode, divKey, basePower) {
  const cc = String(countryCode || 'ENG').toUpperCase();
  const dk = String(divKey || 'd1').toLowerCase();
  const power = Number(basePower || (dk === 'd1' ? 64 : 54));

  if (dk === 'd1') {
    // ENG-D1 (£94M〜£298M) を基準に、中下位は国別放映権係数、上位〜メガは欧州商業収入で0.98まで滑らかに収束
    const engBase = power <= 67
      ? (94000 + Math.max(0, power - 59) * 6800)
      : (power <= 76
        ? (148400 + (power - 67) * 16500)
        : (297000 + (power - 76) * 10000));
    const countryBaseMult = { ENG: 1.00, GER: 0.82, ESP: 0.80, ITA: 0.78, FRA: 0.72 }[cc] ?? 0.80;
    const topT = Math.pow(Math.max(0, Math.min(1, (power - 68) / 10)), 1.35);
    const mult = cc === 'ENG' ? 1.0 : (countryBaseMult + (0.98 - countryBaseMult) * topT);
    const initialFunds = Math.round((engBase * mult) / 500) * 500;
    const supporters = Math.round((19000 + Math.max(0, power - 59) * 1350 + (power >= 77 ? 1500 : 0)) / 500) * 500;
    return { initialFunds, supporters };
  }

  if (cc !== 'ENG' && dk === 'd2') {
    // 非ENG 2部 (basePower 49〜58) 向けバランス型初期資金・基礎ファン数
    const d2Base = 17500 + Math.max(0, power - 49) * 2650;
    const d2Mult = { GER: 0.82, ESP: 0.80, ITA: 0.78, FRA: 0.74 }[cc] ?? 0.78;
    const initialFunds = Math.round((d2Base * d2Mult) / 500) * 500;
    const supporters = Math.round((9500 + Math.max(0, power - 49) * 1100) / 500) * 500;
    return { initialFunds, supporters };
  }

  // ENG 下部リーグ（既存式を維持）
  if (dk === 'd4') {
    return {
      initialFunds: Math.round((2000 + Math.max(0, power - 50) * 350) / 100) * 100,
      supporters: Math.round((2200 + Math.max(0, power - 50) * 380) / 100) * 100
    };
  }
  if (dk === 'd3') {
    return {
      initialFunds: Math.round((4500 + Math.max(0, power - 58) * 750) / 250) * 250,
      supporters: Math.round((4800 + Math.max(0, power - 58) * 650) / 250) * 250
    };
  }
  return {
    initialFunds: Math.round((20000 + Math.max(0, power - 66) * 2800) / 500) * 500,
    supporters: Math.round((10500 + Math.max(0, power - 66) * 1125) / 500) * 500
  };
}

if (typeof window !== 'undefined') {
  window.COUNTRY_LEAGUE_CONFIGS = COUNTRY_LEAGUE_CONFIGS;
  window.getActiveCountry = getActiveCountry;
  window.getCountryLeagueConfig = getCountryLeagueConfig;
  window.getActiveHomeNationality = getActiveHomeNationality;
  window.getYouthScoutRegionDef = getYouthScoutRegionDef;
  window.getYouthScoutRegionsList = getYouthScoutRegionsList;
  window.estimateCountryClubInitialEconomy = estimateCountryClubInitialEconomy;
}

// ロンドン主要ビッグ3（広域ロンドン・ダービーの自動フォールバック対象を主要対決に限定）
const LONDON_DERBY_CLUB_IDS = [
  'northlondon_a', 'london_fc', 'northlondon_w'
];

const DEFAULT_LONDON_DERBY_META = {
  label: 'ロンドン・ダービー',
  kind: 'derby',
  theme: 'crimson',
  attendanceBoost: 0.16,
  fanWinMult: 1.8
};

const DERBY_MATCHUPS = [
  { a: 'manchester_b', b: 'manchester_r', key: 'manchester_derby', label: 'マンチェスター・ダービー', kind: 'derby', theme: 'gold', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'northlondon_a', b: 'northlondon_w', key: 'north_london_derby', label: 'ノースロンドン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.18, fanWinMult: 2.0 },
  { a: 'northlondon_a', b: 'london_fc', key: 'big_london_derby_ac', label: 'ロンドン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'london_fc', b: 'northlondon_w', key: 'big_london_derby_ct', label: 'ロンドン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'northlondon_w', b: 'c01', key: 'london_derby_tw', label: 'ロンドン・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'southlondon_p', b: 'c15', key: 'south_london_derby', label: 'サウスロンドン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'liverpool_b', b: 'merseyside_b', key: 'merseyside_derby', label: 'マージーサイド・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'manchester_r', b: 'liverpool_b', key: 'northwest_classic', label: 'ノースウェスト・クラシック', kind: 'classic', theme: 'gold', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'newcastle_u', b: 'sunderland_a', key: 'tyne_wear_derby', label: 'タイン・ウェア・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'london_fc', b: 'westlondon_c', key: 'west_london_derby', label: 'ウェストロンドン・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'london_fc', b: 'westlondon_b', key: 'west_london_derby_b', label: 'ウェストロンドン・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'westlondon_c', b: 'westlondon_b', key: 'west_london_derby_c', label: 'ウェストロンドン・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'southcoast_c', b: 'c04', key: 'south_coast_derby', label: 'サウスコースト・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'southcoast_c', b: 'c20', key: 'south_coast_derby_b', label: 'サウスコースト・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'c04', b: 'c20', key: 'south_coast_derby_c', label: 'サウスコースト・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'aston_v', b: 'c18', key: 'second_city_derby', label: 'セカンドシティ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'c13', b: 'c14', key: 'south_wales_derby', label: 'サウスウェールズ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'c01', b: 'c15', key: 'east_south_london_derby', label: 'ドックヤーズ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.17, fanWinMult: 1.9 },
  { a: 'c07', b: 'c02', key: 'black_country_derby', label: 'ブラックカントリー・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'c03', b: 'c16', key: 'east_lancashire_derby', label: 'イーストランカシャー・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'southlondon_p', b: 'brighton_g', key: 'm23_derby', label: 'M23ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'manchester_r', b: 'leeds_u', key: 'roses_rivalry', label: 'ローズ・ライバルリー', kind: 'classic', theme: 'gold', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'nottingham_r', b: 'c19', key: 'east_midlands_derby', label: 'イースト・ミッドランズ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'ipswich_t', b: 'c08', key: 'east_anglian_derby', label: 'イースト・アングリア・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'nottingham_r', b: 'l2_05', key: 'nottingham_derby', label: 'ノッティンガム・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'c12', b: 'l1_21', key: 'potteries_derby', label: 'ポッタリーズ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'c11', b: 'l1_15', key: 'bristol_derby', label: 'ブリストル・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'c10', b: 'l1_03', key: 'west_lancashire_derby', label: 'ウェスト・ランカシャー・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'l2_04', b: 'l2_02', key: 'wimbledon_mk_rivalry', label: 'マートン因縁戦', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'l1_01', b: 'l1_16', key: 'cambridgeshire_derby', label: 'ケンブリッジシャー・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'c05', b: 'l1_02', key: 'south_yorkshire_derby', label: 'サウス・ヨークシャー・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'c05', b: 'l1_10', key: 'south_yorkshire_derby_b', label: 'サウス・ヨークシャー・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'sunderland_a', b: 'c06', key: 'tees_wear_derby', label: 'ティーズ・ウェア・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'c23', b: 'l1_06', key: 'lancashire_derby', label: 'ランカシャー・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  { a: 'c21', b: 'l1_13', key: 'cross_border_derby', label: 'クロスボーダー・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.14, fanWinMult: 1.6 },
  // スペイン主要ダービー
  { a: 'es01', b: 'es02', key: 'el_clasico', label: 'エル・クラシコ', kind: 'classic', theme: 'gold', attendanceBoost: 0.20, fanWinMult: 2.2 },
  { a: 'es01', b: 'es03', key: 'madrid_derby', label: 'マドリード・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.18, fanWinMult: 2.0 },
  { a: 'es02', b: 'es18', key: 'barcelona_derby', label: 'バルセロナ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'es05', b: 'es08', key: 'seville_derby', label: 'セビージャ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.18, fanWinMult: 2.0 },
  { a: 'es04', b: 'es07', key: 'basque_derby', label: 'バスク・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.17, fanWinMult: 1.9 },
  { a: 'es09', b: 'es06', key: 'valencia_regional_derby', label: 'バレンシア州ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.15, fanWinMult: 1.7 },
  { a: 'es09', b: 'es_d2_05', key: 'valencia_city_derby', label: 'バレンシア・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'es11', b: 'es_d2_18', key: 'galician_derby', label: 'ガリシア・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'es_d2_07', b: 'es_d2_08', key: 'asturian_derby', label: 'アストゥリアス・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  // イタリア主要ダービー
  { a: 'it01', b: 'it02', key: 'milan_derby', label: 'ミラノ・ダービー', kind: 'derby', theme: 'gold', attendanceBoost: 0.20, fanWinMult: 2.1 },
  { a: 'it01', b: 'it03', key: 'derby_d_italia', label: 'イタリア・ダービー', kind: 'classic', theme: 'gold', attendanceBoost: 0.19, fanWinMult: 2.0 },
  { a: 'it06', b: 'it07', key: 'rome_derby', label: 'ローマ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.18, fanWinMult: 2.0 },
  { a: 'it03', b: 'it10', key: 'turin_derby', label: 'トリノ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'it11', b: 'it_d2_02', key: 'lantern_derby', label: 'ランテルナ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.17, fanWinMult: 1.9 },
  { a: 'it04', b: 'it06', key: 'sun_derby', label: '太陽のダービー', kind: 'classic', theme: 'gold', attendanceBoost: 0.15, fanWinMult: 1.7 },
  // ドイツ主要ダービー
  { a: 'de01', b: 'de03', key: 'der_klassiker', label: 'デア・クラシカー', kind: 'classic', theme: 'gold', attendanceBoost: 0.20, fanWinMult: 2.2 },
  { a: 'de03', b: 'de_d2_03', key: 'revierderby', label: 'ルール・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.19, fanWinMult: 2.0 },
  { a: 'de16', b: 'de_d2_01', key: 'hamburg_derby', label: 'ハンブルク・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.17, fanWinMult: 1.9 },
  { a: 'de11', b: 'de_d2_02', key: 'rhine_derby', label: 'ライン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.17, fanWinMult: 1.9 },
  { a: 'de12', b: 'de_d2_04', key: 'berlin_derby', label: 'ベルリン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  // フランス主要ダービー
  { a: 'fr01', b: 'fr03', key: 'le_classique', label: 'ル・クラスィク', kind: 'classic', theme: 'gold', attendanceBoost: 0.20, fanWinMult: 2.2 },
  { a: 'fr05', b: 'fr18', key: 'rhone_derby', label: 'ローヌ・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.18, fanWinMult: 2.0 },
  { a: 'fr08', b: 'fr02', key: 'cote_dazur_derby', label: 'コート・ダジュール・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'fr04', b: 'fr07', key: 'nord_derby', label: 'ノール・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'fr06', b: 'fr14', key: 'breton_derby', label: 'ブルターニュ・ダービー', kind: 'derby', theme: 'green', attendanceBoost: 0.15, fanWinMult: 1.7 }
];

// 欧州・南米・各国の宿敵（禁断の移籍）クラブ名ペア定義（イングランドは上記 DERBY_MATCHUPS とも自動連携）
const FORBIDDEN_RIVAL_CLUB_PAIRS = [
  // スペイン
  ['マドリード W', 'バルセロナ G'],
  ['マドリード W', 'カスティーリャ R'],
  ['バルセロナ G', 'カタルーニャ B'],
  ['セビージャ W', 'アンダルシア G'],
  // イタリア
  ['ロンバルディア B', 'ミラノ R'],
  ['ロンバルディア B', 'ピエモンテ W'],
  ['ローマ R', 'テヴェレ S'],
  // ドイツ
  ['ミュンヘン R', 'ドルトムント Y'],
  // フランス
  ['パリ B', 'マルセイユ S'],
  ['リヨン W', 'サンテティエンヌ G'],
  // その他欧州
  ['アムステルダム W', 'ロッテルダム R'],
  ['リスボン R', 'ポルト B'],
  ['リスボン R', 'テージョ G'],
  ['グラスゴー G', 'クライド B'],
  ['ボスポラス Y', 'カドゥキョイ Y'],
  ['ボスポラス Y', 'イスタンブール K'],
  ['カドゥキョイ Y', 'イスタンブール K'],
  // 南米
  ['ボカ B', 'リーベル W'],
  ['サンパウロ R', 'サントス W'],
  ['フラメンゴ R', 'サンパウロ R']
];

const SNS_ACCOUNT_POOLS = {
  fan: [
    { displayName: 'もち', handle: '@mochi_92', persona: 'passionate', avatar: { skin: '#f1c27d', hair: '#5a3825', hairStyle: 'beanie', accessory: 'scarf', shirtMode: 'club', bg: '#1e293b' } },
    { displayName: 'むぎ', handle: '@mugi_fc', persona: 'casual', avatar: { skin: '#ffdbac', hair: '#2c1b18', hairStyle: 'short', accessory: 'none', shirtMode: 'club', bg: '#172554' } },
    { displayName: 'くろ', handle: '@kuro_07', persona: 'stats', avatar: { skin: '#f5cfa0', hair: '#1f2937', hairStyle: 'short', accessory: 'glasses', shirtMode: 'dark', bg: '#1e1b4b' } },
    { displayName: 'まる', handle: '@maru_u21', persona: 'youth', avatar: { skin: '#ffdbac', hair: '#b45309', hairStyle: 'bob', accessory: 'none', shirtMode: 'away', bg: '#14532d' } },
    { displayName: 'らむね', handle: '@ramune_99', persona: 'passionate', avatar: { skin: '#e0ac69', hair: '#1c1917', hairStyle: 'cap', accessory: 'scarf', shirtMode: 'away', bg: '#3f1d2b' } },
    { displayName: 'きなこ', handle: '@kinako_xg', persona: 'stats', avatar: { skin: '#f1c27d', hair: '#4a3728', hairStyle: 'spiky', accessory: 'glasses', shirtMode: 'dark', bg: '#0f2942' } },
    { displayName: 'こてつ', handle: '@kotetsu_14', persona: 'passionate', avatar: { skin: '#c68642', hair: '#111827', hairStyle: 'short', accessory: 'scarf', shirtMode: 'club', bg: '#27272a' } },
    { displayName: 'ぽん', handle: '@pon_pint', persona: 'critical', avatar: { skin: '#ffdbac', hair: '#7c2d12', hairStyle: 'short', accessory: 'mustache', shirtMode: 'retro', bg: '#292524' } },
    { displayName: 'うに', handle: '@uni_kits', persona: 'casual', avatar: { skin: '#f5cfa0', hair: '#d97706', hairStyle: 'long', accessory: 'none', shirtMode: 'retro', bg: '#164e63' } },
    { displayName: 'まめ', handle: '@mame_tfl', persona: 'critical', avatar: { skin: '#e0ac69', hair: '#0f172a', hairStyle: 'spiky', accessory: 'headset', shirtMode: 'dark', bg: '#1e293b' } },
    { displayName: 'ごま', handle: '@goma_end', persona: 'passionate', avatar: { skin: '#f1c27d', hair: '#18181b', hairStyle: 'cap', accessory: 'scarf', shirtMode: 'club', bg: '#14532d' } },
    { displayName: 'ねぎ', handle: '@negi_gk1', persona: 'stats', avatar: { skin: '#ffdbac', hair: '#374151', hairStyle: 'short', accessory: 'headset', shirtMode: 'away', bg: '#365314' } },
    { displayName: 'すだち', handle: '@sudachi_6', persona: 'stats', avatar: { skin: '#e0ac69', hair: '#292524', hairStyle: 'bob', accessory: 'glasses', shirtMode: 'club', bg: '#1e3a5f' } },
    { displayName: 'あんこ', handle: '@anko_ko09', persona: 'casual', avatar: { skin: '#f5cfa0', hair: '#1e293b', hairStyle: 'long', accessory: 'headset', shirtMode: 'dark', bg: '#171717' } },
    { displayName: 'もなか', handle: '@monaka_26', persona: 'casual', avatar: { skin: '#ffdbac', hair: '#92400e', hairStyle: 'short', accessory: 'scarf', shirtMode: 'club', bg: '#1c2d27' } },
    { displayName: 'ちくわ', handle: '@chikuwa_sp', persona: 'stats', avatar: { skin: '#c68642', hair: '#1f2937', hairStyle: 'spiky', accessory: 'glasses', shirtMode: 'dark', bg: '#312e81' } },
    { displayName: 'れもん', handle: '@lemon_fc', persona: 'casual', avatar: { skin: '#f1c27d', hair: '#78350f', hairStyle: 'long', accessory: 'none', shirtMode: 'retro', bg: '#3b1f2b' } },
    { displayName: 'みるく', handle: '@milk_no10', persona: 'youth', avatar: { skin: '#8d5524', hair: '#111827', hairStyle: 'spiky', accessory: 'none', shirtMode: 'club', bg: '#1f2937' } },
    { displayName: 'みかん', handle: '@mikan_7', persona: 'critical', avatar: { skin: '#ffdbac', hair: '#b91c1c', hairStyle: 'short', accessory: 'scarf', shirtMode: 'club', bg: '#3f1d1d' } },
    { displayName: '抹茶', handle: '@maccha_fc', persona: 'passionate', avatar: { skin: '#e0ac69', hair: '#334155', hairStyle: 'beanie', accessory: 'none', shirtMode: 'dark', bg: '#0f172a' } },
    { displayName: 'たぬき', handle: '@tanuki_898', persona: 'critical', avatar: { skin: '#f5cfa0', hair: '#94a3b8', hairStyle: 'short', accessory: 'mustache', shirtMode: 'retro', bg: '#2c2520' } },
    { displayName: 'きつね', handle: '@kitsune_11', persona: 'stats', avatar: { skin: '#f1c27d', hair: '#1e293b', hairStyle: 'bob', accessory: 'glasses', shirtMode: 'dark', bg: '#14323f' } },
    { displayName: 'ぺんぎん', handle: '@penguin_21', persona: 'youth', avatar: { skin: '#c68642', hair: '#27272a', hairStyle: 'cap', accessory: 'none', shirtMode: 'away', bg: '#1a2e25' } },
    { displayName: 'かぼす', handle: '@kabosu_ht', persona: 'critical', avatar: { skin: '#8d5524', hair: '#09090b', hairStyle: 'beanie', accessory: 'glasses', shirtMode: 'club', bg: '#292038' } },
    { displayName: 'わさび', handle: '@wasabi_99', persona: 'stats', avatar: { skin: '#f1c27d', hair: '#3b2f2f', hairStyle: 'short', accessory: 'glasses', shirtMode: 'club', bg: '#0f172a' } },
    { displayName: 'しらす', handle: '@shirasu_00', persona: 'passionate', avatar: { skin: '#e0ac69', hair: '#111827', hairStyle: 'beanie', accessory: 'scarf', shirtMode: 'away', bg: '#1e293b' } },
    { displayName: 'とまと', handle: '@tomato_18', persona: 'youth', avatar: { skin: '#ffdbac', hair: '#d97706', hairStyle: 'short', accessory: 'none', shirtMode: 'club', bg: '#14532d' } },
    { displayName: 'めろん', handle: '@melon_88', persona: 'critical', avatar: { skin: '#f5cfa0', hair: '#64748b', hairStyle: 'short', accessory: 'mustache', shirtMode: 'retro', bg: '#27272a' } },
    { displayName: 'ここあ', handle: '@cocoa_fb2', persona: 'stats', avatar: { skin: '#c68642', hair: '#1e293b', hairStyle: 'spiky', accessory: 'glasses', shirtMode: 'dark', bg: '#1e3a5f' } },
    { displayName: 'ぱん', handle: '@pan_fc24', persona: 'passionate', avatar: { skin: '#ffdbac', hair: '#4a3728', hairStyle: 'cap', accessory: 'scarf', shirtMode: 'club', bg: '#3f1d2b' } },
    { displayName: 'Kuro', handle: '@kuro_v96', persona: 'critical', avatar: { skin: '#f1c27d', hair: '#94a3b8', hairStyle: 'beanie', accessory: 'mustache', shirtMode: 'retro', bg: '#1f2937' } },
    { displayName: 'Shiro', handle: '@shiro_22', persona: 'youth', avatar: { skin: '#e0ac69', hair: '#18181b', hairStyle: 'bob', accessory: 'headset', shirtMode: 'away', bg: '#172554' } },
    { displayName: 'Neko', handle: '@neko_fc', persona: 'passionate', avatar: { skin: '#8d5524', hair: '#0f172a', hairStyle: 'spiky', accessory: 'scarf', shirtMode: 'club', bg: '#3b1f2b' } },
    { displayName: 'Tora', handle: '@tora_xg', persona: 'stats', avatar: { skin: '#f5cfa0', hair: '#334155', hairStyle: 'short', accessory: 'glasses', shirtMode: 'dark', bg: '#14323f' } },
    { displayName: 'Kuma', handle: '@kuma_east', persona: 'casual', avatar: { skin: '#ffdbac', hair: '#7c2d12', hairStyle: 'long', accessory: 'none', shirtMode: 'club', bg: '#1c2d27' } },
    { displayName: 'Roku', handle: '@roku_tac', persona: 'critical', avatar: { skin: '#f1c27d', hair: '#1f2937', hairStyle: 'short', accessory: 'glasses', shirtMode: 'dark', bg: '#171717' } },
    { displayName: 'Hachi', handle: '@hachi_08', persona: 'casual', avatar: { skin: '#e0ac69', hair: '#5a3825', hairStyle: 'bob', accessory: 'none', shirtMode: 'club', bg: '#164e63' } },
    { displayName: 'Zero', handle: '@zero_u21', persona: 'youth', avatar: { skin: '#f5cfa0', hair: '#2c1b18', hairStyle: 'cap', accessory: 'none', shirtMode: 'away', bg: '#1a2e25' } },
    { displayName: 'Nova', handle: '@nova_ck', persona: 'stats', avatar: { skin: '#c68642', hair: '#09090b', hairStyle: 'short', accessory: 'glasses', shirtMode: 'dark', bg: '#312e81' } },
    { displayName: 'Pulse', handle: '@pulse_away', persona: 'passionate', avatar: { skin: '#ffdbac', hair: '#b45309', hairStyle: 'beanie', accessory: 'scarf', shirtMode: 'away', bg: '#292524' } },
    { displayName: 'Echo', handle: '@echo_ctrl', persona: 'critical', avatar: { skin: '#f1c27d', hair: '#374151', hairStyle: 'long', accessory: 'glasses', shirtMode: 'dark', bg: '#1e1b4b' } },
    { displayName: 'Kaze', handle: '@kaze_mid', persona: 'casual', avatar: { skin: '#8d5524', hair: '#111827', hairStyle: 'short', accessory: 'headset', shirtMode: 'club', bg: '#0f2942' } },
    { displayName: 'Ame', handle: '@ame_fin', persona: 'stats', avatar: { skin: '#f5cfa0', hair: '#292524', hairStyle: 'short', accessory: 'glasses', shirtMode: 'dark', bg: '#2c2520' } },
    { displayName: 'Yoru', handle: '@yoru_end', persona: 'passionate', avatar: { skin: '#e0ac69', hair: '#1c1917', hairStyle: 'spiky', accessory: 'scarf', shirtMode: 'club', bg: '#3f1d1d' } },
    { displayName: 'Hoshi', handle: '@hoshi_19', persona: 'youth', avatar: { skin: '#ffdbac', hair: '#78350f', hairStyle: 'long', accessory: 'none', shirtMode: 'club', bg: '#14532d' } },
    { displayName: 'Tsuki', handle: '@tsuki_7p', persona: 'stats', avatar: { skin: '#f1c27d', hair: '#4a3728', hairStyle: 'bob', accessory: 'glasses', shirtMode: 'dark', bg: '#1e293b' } },
    { displayName: 'Mori', handle: '@mori_04', persona: 'casual', avatar: { skin: '#c68642', hair: '#27272a', hairStyle: 'cap', accessory: 'none', shirtMode: 'retro', bg: '#27272a' } },
    { displayName: 'Umi', handle: '@umi_sub', persona: 'youth', avatar: { skin: '#f5cfa0', hair: '#1e293b', hairStyle: 'beanie', accessory: 'scarf', shirtMode: 'away', bg: '#292038' } }
  ],
  media: [
    { displayName: 'フットボール・タイムズ番記', handle: '@ft_club_beat', iconType: 'press', accent: '#38bdf8' },
    { displayName: 'PITCH ANALYTICS JP', handle: '@pitch_data_lab', iconType: 'chart', accent: '#2ecc71' },
    { displayName: '英国フットボール通信', handle: '@uk_football_wire', iconType: 'wire', accent: '#a78bfa' },
    { displayName: 'マッチデイ・レビュー', handle: '@matchday_review', iconType: 'mic', accent: '#fb7185' },
    { displayName: '欧州フットボール戦術誌', handle: '@euro_tactics_mag', iconType: 'tactics', accent: '#2dd4bf' },
    { displayName: 'スタジアム現場レポート', handle: '@touchline_press', iconType: 'camera', accent: '#fbbf24' },
    { displayName: 'アルビオン・サッカー日報', handle: '@albion_daily_fc', iconType: 'press', accent: '#60a5fa' },
    { displayName: 'ネクストジェン・スカウト誌', handle: '@nextgen_scout_jp', iconType: 'chart', accent: '#34d399' },
    { displayName: 'フットボール財務ウォッチ', handle: '@club_econ_desk', iconType: 'wire', accent: '#c084fc' }
  ],
  transfer: [
    { displayName: '移籍市場インサイダー', handle: '@transfer_insider_uk', iconType: 'transfer', accent: '#f59e0b', verified: true },
    { displayName: '欧州メルカート速報', handle: '@mercato_watch_eu', iconType: 'transfer', accent: '#fbbf24', verified: true },
    { displayName: 'スカウトネットワーク通信', handle: '@scout_wire_live', iconType: 'transfer', accent: '#f97316', verified: true },
    { displayName: '契約・移籍リポート', handle: '@deal_sheet_daily', iconType: 'transfer', accent: '#eab308', verified: true },
    { displayName: '移籍動向トラック', handle: '@window_tracker_uk', iconType: 'transfer', accent: '#fb923c', verified: true }
  ],
  ob: [
    { displayName: 'Gary Dawson', handle: '@garydawson_fc', verified: true, avatar: { skin: '#f1c27d', hair: '#94a3b8', hairStyle: 'short', accessory: 'mustache', shirtMode: 'retro', bg: '#2c2520' } },
    { displayName: 'Paul Henderson', handle: '@phenderson_6', verified: true, avatar: { skin: '#ffdbac', hair: '#64748b', hairStyle: 'short', accessory: 'glasses', shirtMode: 'retro', bg: '#1e293b' } },
    { displayName: 'Martin Sinclair', handle: '@msinclair_gk', verified: true, avatar: { skin: '#e0ac69', hair: '#334155', hairStyle: 'beanie', accessory: 'headset', shirtMode: 'dark', bg: '#172554' } },
    { displayName: 'Alan Whitmore', handle: '@alanwhitmore8', verified: true, avatar: { skin: '#c68642', hair: '#475569', hairStyle: 'short', accessory: 'glasses', shirtMode: 'retro', bg: '#1e1b4b' } },
    { displayName: 'Steve Gallagher', handle: '@steveg_9', verified: true, avatar: { skin: '#f5cfa0', hair: '#78350f', hairStyle: 'short', accessory: 'mustache', shirtMode: 'club', bg: '#3f1d2b' } },
    { displayName: 'Colin Redfern', handle: '@colinredfern', verified: true, avatar: { skin: '#8d5524', hair: '#94a3b8', hairStyle: 'short', accessory: 'none', shirtMode: 'retro', bg: '#14532d' } },
    { displayName: 'Ian McAllister', handle: '@ianmcallister', verified: true, avatar: { skin: '#f1c27d', hair: '#475569', hairStyle: 'short', accessory: 'none', shirtMode: 'retro', bg: '#1f2937' } },
    { displayName: 'Graham Thornton', handle: '@gthornton_tv', verified: true, avatar: { skin: '#ffdbac', hair: '#94a3b8', hairStyle: 'short', accessory: 'headset', shirtMode: 'dark', bg: '#0f2942' } }
  ]
};

const SNS_PROCEDURAL_NAME_PARTS = {
  anonNicknames: [
    { name: 'もち', romaji: 'mochi' }, { name: 'ぽてと', romaji: 'potato' }, { name: 'さいだー', romaji: 'cider' },
    { name: 'ビスケット', romaji: 'biscuit' }, { name: 'ぷりん', romaji: 'pudding' }, { name: 'よもぎ', romaji: 'yomogi' },
    { name: 'そらまめ', romaji: 'soramame' }, { name: 'こめ', romaji: 'kome' }, { name: 'ゆずこ', romaji: 'yuzuko' },
    { name: 'あられ', romaji: 'arare' }, { name: 'おにぎり', romaji: 'onigiri' }, { name: 'わっふる', romaji: 'waffle' },
    { name: 'しろくま', romaji: 'shirokuma' }, { name: 'もふ', romaji: 'mofu' }, { name: 'ぴの', romaji: 'pino' },
    { name: 'かぷちーの', romaji: 'cappu' }, { name: 'らすく', romaji: 'rusk' }, { name: 'ぽんず', romaji: 'ponzu' },
    { name: 'くるみ', romaji: 'kurumi' }, { name: 'あんず', romaji: 'anzu' }, { name: 'もずく', romaji: 'mozuku' },
    { name: 'しゃけ', romaji: 'shake' }, { name: 'たまご', romaji: 'tamago' }, { name: 'なつみかん', romaji: 'natsumi' },
    { name: 'こはく', romaji: 'kohaku' }, { name: 'すいせい', romaji: 'suisei' }, { name: 'りんね', romaji: 'rinne' },
    { name: 'あさぎり', romaji: 'asagiri' }, { name: 'よぞら', romaji: 'yozora' }, { name: 'ひだまり', romaji: 'hidamari' },
    { name: 'Velo', romaji: 'velo' }, { name: 'Aero', romaji: 'aero' }, { name: 'Nami', romaji: 'nami' },
    { name: 'Kumo', romaji: 'kumo' }, { name: 'Moco', romaji: 'moco' }, { name: 'Solu', romaji: 'solu' },
    { name: 'Lumen', romaji: 'lumen' }, { name: 'Breeze', romaji: 'breeze' }, { name: 'Flint', romaji: 'flint' },
    { name: 'Clover', romaji: 'clover' }, { name: 'Maple', romaji: 'maple' }, { name: 'Comet', romaji: 'comet' }
  ],
  handleSuffixes: ['', '', '', '', '99', '07', '24', '_fc']
};

const SNS_POSITION_LEXICON = {
  GK: {
    titles: ['守護神', '最後の砦', '頼れる守護神', '絶対的GK', 'ゴールキーパー'],
    praisePhrases: [
      'ビッグセーブ連発でチームを救った',
      'ゴールに鍵をかけたような安定感だった',
      '決定機をことごとくシャットアウトした',
      'ハイボール処理も至近距離の反応も完璧だった',
      'あの1対1を止めるのはさすがに反則級'
    ],
    signingPhrases: [
      'ゴール前に頼れる守護神が加わるのはデカすぎる',
      '最後の砦として後ろからチームを引き締めてくれそう',
      'シュートストップに優れた守護神の確保は大きい',
      'これで最終ラインの安心感が一気に跳ね上がる',
      'ビッグセーブで勝点を拾えるGKが来てくれた'
    ],
    tags: ['#守護神', '#最後の砦', '#ビッグセーブ']
  },
  DF: {
    titles: ['鉄壁DF', '守備の要', '対人最強DF', '最終ラインのリーダー', '空中戦の覇者'],
    praisePhrases: [
      '対人最強すぎて相手FWが完全に沈黙してた',
      'クリーンシートの立役者として文句なしの出来',
      '空中戦をことごとく跳ね返して鉄壁だった',
      'カバーリングの速さと読みの鋭さが別格',
      '最終ラインの統率力がマジで頼もしすぎる'
    ],
    signingPhrases: [
      '対人最強のDFが来て最終ラインが鉄壁になりそう',
      'クリーンシートを増やせる守備の要の加入は心強い',
      '空中戦の覇者が加わってセットプレーも安心感が出る',
      '後ろが安定すれば前線も思い切り仕掛けられる',
      '最終ラインの強度を一段上げる的確な補強だ'
    ],
    tags: ['#鉄壁', '#クリーンシート', '#対人最強']
  },
  MF: {
    titles: ['中盤の心臓', 'ゲームメーカー', '司令塔', '中盤のダイナモ', 'マエストロ'],
    praisePhrases: [
      '中盤の心臓としてゲームを完全に支配してた',
      'タクトを振るうパスセンスがえぐすぎる',
      'セカンドボール回収と配球の質が別次元',
      '攻守のつなぎ役としてピッチの至る所に顔を出してた',
      'リズムを作るゲームメーカーぶりが圧巻だった'
    ],
    signingPhrases: [
      '中盤の心臓になれるゲームメーカー獲得は激アツ',
      'タクトを振るうパスセンスで攻撃の質が一気に変わりそう',
      '中盤の強度と展開力を両立できる選手の加入はデカい',
      'ビルドアップの出口が増えるだけで戦術の幅が広がる',
      '中盤を支配できる司令塔タイプはずっと欲しかった'
    ],
    tags: ['#中盤の心臓', '#ゲームメーカー', '#パスセンス']
  },
  FW: {
    titles: ['新エース', '点取り屋', '決定力の塊', '攻撃の軸', 'サイドの切り込み隊長'],
    praisePhrases: [
      'ここ一番の決定力がまさに点取り屋そのもの',
      'サイドの切り込み隊長として相手守備陣を切り裂いた',
      'ゴール前での嗅覚と冷静さが完全にエースの風格',
      '仕掛けるたびにスタジアムが沸く破壊力だった',
      '前線からの圧とフィニッシュの質が文句なし'
    ],
    signingPhrases: [
      '待望の新エース候補が来て得点力アップ確定だな',
      '決定力の高い点取り屋の加入はマジで心強い',
      'サイドの切り込み隊長として相手DFを翻弄してほしい',
      'ゴールを量産できる攻撃の軸がついに揃った',
      '前線のバリエーションが一気に増えて楽しみすぎる'
    ],
    tags: ['#新エース', '#点取り屋', '#決定力']
  }
};

const SNS_DYNAMIC_DICTIONARY = {
  official: {
    career_start: {
      openings: [
        '新GMとして {gmName} 氏が就任しました。',
        '{gmName} 新GMを迎え、新たなクラブ体制が始動します。',
        '本日より {gmName} 氏がGMとして編成の指揮を執ります。',
        '{club} の新たな一歩として {gmName} 体制がスタートしました。',
        '強化部門の新トップに {gmName} 氏が就任いたしました。'
      ],
      reasons: [
        '目標の {targetLabel} 達成に向け、スカッドと育成の強化を加速させます。',
        '今季も {targetLabel} を掲げ、現場スタッフと一体で準備を進めてまいります。',
        'サポーターの皆様と共に {targetLabel} を掴むべく、新シーズンへ挑みます。',
        '攻守の競争力を磨き上げ、目標達成への歩みを確かなものにしてまいります。'
      ],
      tags: ['#新体制始動', '#シーズン開幕']
    },
    preseason_update: {
      openings: [
        'トップチームは新シーズン開幕に向け、プレシーズントレーニングを実施中です。',
        '開幕準備が本格化。{manager} 監督のもとで戦術確認が進んでいます。',
        '新たな戦いに備え、選手たちは高い集中力でキャンプに臨んでいます。',
        '新体制でのチーム作りが進行中。フィジカルと連係面の仕上げに入りました。'
      ],
      reasons: [
        '目標の {targetLabel} に向け、新戦力と既存選手の融合を深めています。',
        'プレシーズンマッチを通じてベストな組み合わせを見極めてまいります。',
        '若手からベテランまで激しい競争が生まれており、開幕へ手応えを感じています。',
        '開幕戦で最高のスタートを切れるよう、引き続き準備を重ねてまいります。'
      ],
      tags: ['#プレシーズン', '#開幕準備']
    },
    preseason_match: {
      openings: [
        '{comp} の {opp} 戦は {score} で終了しました。',
        'プレシーズンマッチ {opp} 戦は {score} という結果になりました。',
        '{comp} で {opp} と対戦し、{score} で90分を終えています。',
        '調整の一戦となった {opp} 戦は {score} での決着となりました。'
      ],
      reasons: [
        '複数の戦術パターンや若手起用を試し、開幕へ向け貴重な実戦データを収穫しました。',
        '試合勘を取り戻しつつ連係面を確認でき、シーズン本番へ向け前進しています。',
        '選手たちのコンディションも着実に上がっており、さらなる完成度向上を図ります。',
        '現地までお越しいただいたサポーターの皆様の温かい応援に感謝申し上げます。'
      ],
      tags: ['#プレシーズン', '#WCT']
    },
    match_win: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} で勝利しました。',
        'フルタイム。{opp} を {score} で下し、勝点3を獲得しました。',
        '{comp} {opp} 戦は {score} での白星となりました。',
        '試合終了。{opp} との一戦を {score} で制しています。'
      ],
      reasons: [
        '現在リーグ第{rank}位。{attendanceText}が選手たちの力強い背中を押しました。',
        '90分間集中力を保ち切り、現在第{rank}位につけています。熱い声援に感謝します。',
        '攻守の規律を貫いての勝利で第{rank}位。次節へ向け良い準備を続けます。',
        'スタジアムと画面越しからの熱いサポート、誠にありがとうございました。'
      ],
      tags: ['#勝利', '#試合結果']
    },
    match_draw: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} の引き分けでした。',
        'フルタイム。{opp} 戦は {score} で勝点1を分け合っています。',
        '{comp} の {opp} 戦は {score} のドローでタイムアップとなりました。',
        '試合終了。{opp} との激闘は {score} の引き分けに終わりました。'
      ],
      reasons: [
        '勝点1を加え現在第{rank}位。次節での勝利へ向け修正を図ります。',
        '最後までゴールを目指した選手たちへの後押しに感謝申し上げます。',
        '課題を整理し、次の試合で勝点3を掴むべくトレーニングに励みます。',
        '厳しい日程の中で得た勝点1を次戦の白星へ繋げてまいります。'
      ],
      tags: ['#試合結果', '#勝点1']
    },
    match_loss: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} での敗戦となりました。',
        'フルタイム。{opp} に {score} で敗れ、悔しい結果となりました。',
        '{comp} の {opp} 戦は {score} で一歩及ばず黒星となりました。',
        '試合終了。{opp} 戦は {score} という厳しい結果に終わっています。'
      ],
      reasons: [
        '現在第{rank}位。内容を精査し、次節での巻き返しを誓います。',
        '熱い声援に応えられず申し訳ありません。明日から全力で立て直します。',
        '勝敗を分けた細部を修正し、次の試合で必ず結果を示します。',
        '現地・画面越しでのサポートに感謝し、次戦の勝利へ切り替えます。'
      ],
      tags: ['#試合結果', '#次戦へ']
    },
    cup_win: {
      openings: [
        '試合終了。{comp} {opp} 戦を {score} で制し、次ラウンドへ進出しました。',
        '{comp} 突破決定。{opp} との一戦に {score} で勝利しました。',
        'トーナメント戦勝利。{comp} {opp} 戦を {score} で勝ち上がっています。',
        'フルタイム。{comp} で {opp} を {score} で破り、次のステージへ進みます。'
      ],
      reasons: [
        '一発勝負の緊張感の中で集中を貫き、大きな白星を掴みました。',
        '{attendanceText}の熱い後押しが、厳しいトーナメントを勝ち抜く力になりました。',
        '次のラウンドでもクラブの誇りを胸に、タイトルへ向けて全力で挑みます。',
        '現地・画面越しでの熱いご声援に心より感謝申し上げます。'
      ],
      tags: ['#カップ戦勝利', '#次戦進出']
    },
    cup_loss: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} で敗れ、大会から姿を消すことになりました。',
        '{comp} 敗退。{opp} とのトーナメント戦は {score} で一歩及びませんでした。',
        'フルタイム。{comp} {opp} 戦は {score} となり、次のラウンドへ進めませんでした。',
        '試合終了。{opp} との {comp} は {score} での悔しい敗戦となりました。'
      ],
      reasons: [
        '最後まで勝利を目指した選手たちへの熱い応援、誠にありがとうございました。',
        'この悔しさを糧にチームを立て直し、残りの公式戦に全力を注ぎます。',
        '多くのサポーターの声援に応えられず申し訳ありません。次戦へ切り替えます。',
        '敗戦の課題を真摯に受け止め、さらに強い姿をお見せできるよう精進します。'
      ],
      tags: ['#カップ戦', '#切り替え']
    },
    euro_win: {
      openings: [
        '欧州の舞台で勝利。{comp} {opp} 戦を {score} で制しました。',
        'フルタイム。{comp} の {opp} 戦は {score} で価値ある白星となりました。',
        '{comp} 勝利。{opp} との欧州決戦を {score} で勝ち切りました。',
        '試合終了。{comp} で {opp} を {score} で破り、欧州戦線で弾みをつけました。'
      ],
      reasons: [
        '欧州の強豪との一戦で確かな勝負強さを示し、クラブに大きな成果をもたらしました。',
        '{attendanceText}が選手たちの背中を押し、欧州の夜に最高の結果を届けられました。',
        'この勢いをそのままに、過密日程をチーム一丸で戦い抜いてまいります。',
        '遠方まで駆けつけてくださったサポーターの皆様に深く感謝申し上げます。'
      ],
      tags: ['#欧州コンペ', '#勝利']
    },
    euro_draw: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} の引き分けで終えました。',
        'フルタイム。{comp} の {opp} との欧州戦は {score} のドローとなりました。',
        '{comp} {opp} 戦は90分の激闘の末、{score} で勝点を分け合っています。',
        '欧州の舞台での一戦、{comp} {opp} 戦は {score} という結果になりました。'
      ],
      reasons: [
        '強敵相手に粘り強く戦い抜き、次の欧州戦に繋がる重要な結果を持ち帰りました。',
        '最後まで諦めずにゴールを狙い続けた姿勢を次戦の勝利へ繋げていきます。',
        '欧州コンペと国内戦の両立へ向け、コンディションを整えて次節に臨みます。',
        '熱い応援を送り続けてくださったすべての皆様に心より感謝いたします。'
      ],
      tags: ['#欧州コンペ', '#激闘']
    },
    euro_loss: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} の敗戦となりました。',
        'フルタイム。欧州の舞台 {comp} で {opp} に {score} と一歩及びませんでした。',
        '{comp} の {opp} 戦は {score} での悔しい黒星となりました。',
        '試合終了。強豪 {opp} との {comp} は {score} という厳しい結果に終わりました。'
      ],
      reasons: [
        '欧州基準の強度から得た課題を糧に、次の対戦での巻き返しを期します。',
        '悔しい結果となりましたが、大会はまだ続きます。全力で立て直してまいります。',
        '応援してくださった皆様の期待に応えるべく、次戦へ向けて準備を進めます。',
        'この経験を無駄にせず、チーム一丸となって次の試合へ切り替えます。'
      ],
      tags: ['#欧州コンペ', '#次戦勝利へ']
    },
    club_update: {
      openings: [
        'トップチームは次節に向け、高い強度でトレーニングを行いました。',
        'チームは現在第{rank}位。次の一戦へ向け戦術確認を実施しています。',
        '目標の {targetLabel} へ向け、選手・スタッフ一丸で調整中です。',
        '次節キックオフに向け、攻守の連携をさらに深めています。'
      ],
      reasons: [
        '{manager} 監督のもと、ピッチ内に健全なポジション争いが生まれています。',
        'コンディション管理とセットプレー精度を高め、週末の試合に臨みます。',
        '若手とベテランが刺激し合い、チーム全体の完成度が上がっています。',
        '引き続き {club} への熱いご声援をよろしくお願いいたします。'
      ],
      tags: ['#クラブ近況', '#次戦へ']
    },
    signing: {
      openings: [
        '{player} 選手の{dealText}が決定しました。',
        '{club} は {player} 選手の{dealText}を正式に発表いたします。',
        '新戦力として {pos} の {player} 選手が加入いたします。',
        '{player} 選手が{dealText}で {club} の一員に加わります。'
      ],
      reasons: [
        '{roleLabel}として目標の {targetLabel} 達成へ向け大きな力になります。',
        '{manager} 監督のシステムに適性が高く、{signingRoleExpectation}',
        '新しい背番号を背負う {player} 選手へ温かい声援をお願いいたします。',
        'メディカルチェックを完了し、間もなくチームへ合流する予定です。'
      ],
      tags: ['#新加入', '#公式発表']
    },
    youth: {
      openings: [
        'アカデミー出身の {player} 選手がトップチームへ昇格しました。',
        '生え抜きの {player} 選手がプロ契約を締結しました。',
        '期待の若手 {player} 選手がトップチームのスカッドに加わります。',
        '育成組織で成長した {player} 選手のトップ昇格を発表します。'
      ],
      reasons: [
        '背番号 #{squadNo} を背負い、トップチームのポジション争いに挑みます。',
        'アカデミー指導陣が高く評価する逸材へ温かい応援をお願いします。',
        'クラブのDNAを受け継ぐ新星の躍動にどうぞご期待ください。',
        'すでに練習へ合流しており、デビューの瞬間を目指し励んでいます。'
      ],
      tags: ['#アカデミー昇格', '#生え抜き']
    },
    manager_appointed: {
      openings: [
        'トップチームの新監督に {manager} 氏が就任しました。',
        '{manager} 氏を新たな指揮官として迎え入れることが決定しました。',
        '新体制の指揮官として {manager} 監督の就任を発表します。',
        '{club} の新監督に {manager} 氏が正式決定いたしました。'
      ],
      reasons: [
        '得意陣形 {formation} と {myTactic} で目標達成を目指します。',
        '明確な戦術哲学で現有戦力のポテンシャルを最大限に引き出します。',
        '{manager} 監督のもとで戦うチームへの熱い後押しをお願いします。',
        'さっそく戦術の落とし込みに着手し、新陣容で初陣へ備えます。'
      ],
      tags: ['#新監督就任', '#新体制']
    },
    commercial: {
      openings: [
        '今季の本拠地が {stadium} に確定しました。',
        '今季のホームスタジアムを {stadium} に決定いたしました。',
        '{stadium} を舞台とする今季の興行プランが始動します。',
        'ホーム拠点 {stadium} の収容 {capacity} 席体制が整いました。'
      ],
      reasons: [
        '最高の観戦環境を整え、ホームでの熱い後押しをお待ちしております。',
        'チケット・グッズ展開と合わせ、魅力あるホームゲームを演出します。',
        '今シーズンも {stadium} をチームカラーに染め上げてください。',
        '満員のスタンドと共に多くの勝利を掴み取りにまいります。'
      ],
      tags: ['#スタジアム', '#ホームゲーム']
    },
    milestone: {
      openings: [
        '#{squadNo} {player} 選手が {milestoneTitle} を達成しました。',
        '{player} 選手がクラブ記録の {milestoneTitle} に到達しました。',
        'チームを支える {player} 選手が {milestoneTitle} の偉業を達成。',
        '節目の記録 {milestoneTitle} を {player} 選手が達成しました。'
      ],
      reasons: [
        '日々の努力が実を結んだ誇らしい瞬間を皆様と祝福します。',
        'クラブの歴史に刻まれる大台。今後のさらなる活躍にご期待ください。',
        '揺るぎない献身を続ける背番号 #{squadNo} への拍手をお願いします。',
        'この通過点を糧に、さらなる記録更新へ歩みを進めてまいります。'
      ],
      tags: ['#偉業達成', '#クラブ記録']
    },
    retirement: {
      openings: [
        '通算 {apps} 試合出場の {player} 選手が今季限りで引退します。',
        'クラブを支えたレジェンド {player} 選手の現役引退を発表します。',
        '{player} 選手が今シーズンをもってスパイクを脱ぐこととなりました。',
        'クラブの象徴 {player} 選手が今季終了で現役生活に幕を下ろします。'
      ],
      reasons: [
        '{retiredNote}',
        'これまでの多大なる貢献に心より感謝申し上げます。{retiredNote}',
        '通算 {apps} 試合の誇りを胸に、最後の瞬間まで共に戦います。',
        'レジェンドの新たな門出に温かいご声援をお願いいたします。'
      ],
      tags: ['#レジェンド引退', '#感謝']
    },
    championship: {
      openings: [
        'CHAMPIONS！ {club} が Season {season} リーグ優勝を達成しました。',
        'ついに頂点へ。{club} が Season {season} の王座を掴み取りました。',
        '歓喜の瞬間。Season {season} のタイトルは {club} の手に渡りました。',
        '長き戦いを制し、{club} がリーグチャンピオンに輝きました。'
      ],
      reasons: [
        '選手・スタッフ・全サポーター一丸で掴み取った最高の栄冠です。',
        'どんな時も響き渡った皆様の声援が最大の原動力となりました。',
        'この歴史的瞬間をすべてのファンと共に分かち合います。',
        '皆様、本当にありがとうございました。我々がチャンピオンです！'
      ],
      tags: ['#CHAMPIONS', '#リーグ優勝']
    },
    season_review: {
      openings: [
        'Season {season} 終了。{divLabel} 最終順位は第{rank}位でした。',
        'Season {season} が閉幕し、{divLabel} 第{rank}位で完走しました。',
        '全日程を終了し、{divLabel} 第{rank}位で今季を終えています。',
        '一年間の激闘が終了。最終順位第{rank}位で来季へ向かいます。'
      ],
      reasons: [
        '{cmvpName} の活躍をはじめベスト11へ {best11Count} 名が選出されました。',
        '1年間の熱い応援に感謝申し上げます。すでに来季への準備が始まっています。',
        '得た経験と課題を糧に、新シーズンはさらなる高みを目指します。',
        '変わらぬ愛とサポートに心より御礼申し上げます。来季も共に！'
      ],
      tags: ['#SeasonReview', '#感謝']
    },
    window_closed: {
      openings: [
        '{windowLabel} が閉幕し、今シーズンの登録スカッドが確定しました。',
        '{windowLabel} の全移籍手続きが完了したことをお知らせします。',
        '激動の{windowLabel}が終了し、新たな陣容が出揃いました。',
        '{windowLabel} の締め切りを迎え、編成作業が完了いたしました。'
      ],
      reasons: [
        '加入 {inCount} 名・放出 {outCount} 名の動きを経て目標達成へ挑みます。',
        '新戦力と既存主力の融合にどうぞご期待ください。',
        '確定したメンバーへの熱い後押しを引き続きお願いいたします。',
        'ここからはピッチ上の結果で皆様の期待に応えてまいります。'
      ],
      tags: ['#WindowClosed', '#スカッド確定']
    }
  },
  transfer: {
    shortlist_leak: {
      openings: [
        '独自情報。{club} が {player} を獲得候補リストへ登録した模様。',
        '市場速報。{club} の強化部が {pos} の {player} をターゲット入りさせた。',
        'リーク情報。{club} が {player} の獲得調査を本格化させているようだ。',
        '関係筋によると、{club} のショートリスト上位に {player} の名がある。'
      ],
      reasons: [
        '評価額は {fee} 前後。{myTactic} への適性が高く評価されている段階だ。',
        '{pos} の戦力底上げが狙いで、近く具体的な条件打診へ進む可能性がある。',
        '{signingPhrase}との見方が強く、交渉テーブルの動きに注目が集まる。',
        '他クラブの動向次第では一気にオファー提示へ踏み切る構えだ。'
      ],
      tags: ['#移籍噂', '#ターゲット情報']
    },
    outgoing_offer_leak: {
      openings: [
        '交渉進展。{club} が {player} 獲得へ {fee} 規模の正式オファーを提示。',
        'メルカート速報。{club} が {player} の獲得交渉でクラブ間協議に入った。',
        '最新リーク。{club} が {pos} の目標 {player} に {fee} の条件を送付した模様。',
        '動きあり。{club} が {player} へ {fee} での正式アプローチを開始。'
      ],
      reasons: [
        '保有クラブが条件を精査中。合意に達すれば即座に契約完了へ向かう見通し。',
        '目標の {targetLabel} へ向け早期決着を望んでおり、条件折衝が山場だ。',
        '選手側も新プロジェクトに関心を示しており、数日以内の進展が待たれる。',
        '成立すればウィンドウ屈指の好ディールになるだけに交渉の行方に注目だ。'
      ],
      tags: ['#移籍交渉', '#オファー情報']
    },
    incoming_offer_leak: {
      openings: [
        '引き抜き警戒。{club} の {player} に対し {buyer} から {fee} のオファーが届いた。',
        '他クラブ接触。{buyer} が {player} 獲得を狙い {fee} 規模の打診を行った模様。',
        '市場ニュース。{buyer} が {club} の主力 {player} に熱視線を送っている。',
        '注目動向。{player} を巡り {buyer} が {fee} で獲得へ動き出したようだ。'
      ],
      reasons: [
        '主力を守り抜くか、資金化して再投資に踏み切るか {gmName} GMの判断に注目。',
        '提示額は魅力的だが戦力への影響も大きく、フロントは慎重に精査している。',
        '{buyer} 側は粘り強い姿勢を見せており、交渉の攻防が激化しそうだ。',
        'クラブの今季を左右する分岐点としてファンも動向を固唾をのんで見守る。'
      ],
      tags: ['#移籍オファー', '#去就注目']
    },
    expiring_contract: {
      openings: [
        '契約状況に注目。{player} の契約は残り {contractYears} 年となっている。',
        '去就に思惑。契約残 {contractYears} 年の {player} を複数クラブが注視中。',
        '市場の焦点。{club} の {player} は現行契約が残り {contractYears} 年を切った。',
        '更新か売却か。残り契約 {contractYears} 年の {player} に他所から関心の噂。'
      ],
      reasons: [
        '延長合意に至らなければ次回ウィンドウでの流出リスクが高まる局面だ。',
        'チームの核として機能しているだけに、早急な契約延長交渉が急務となる。',
        '代理人とクラブの条件すり合わせがタイムラインの注目トピックになりそうだ。',
        'フリーや割安での流出を防ぐためにも先手を打った対応が求められる。'
      ],
      tags: ['#契約延長', '#去就動向']
    },
    signing_done: {
      openings: [
        'ディール成立。{club} が {player} を{dealText}で獲得し完全合意。',
        '移籍完了。{player} の {club} 加入が決まり書類手続きもすべて終了。',
        '補強決定。{club} が {pos} の {player} を射止めることに成功した。',
        '市場速報。{player} の {club} への{dealText}が正式にまとまった。'
      ],
      reasons: [
        '{signingPhrase}。今後のさらなる躍進へ的確なピースが揃った。',
        '条件面も合理的で、{roleLabel}枠として {manager} 監督の戦術に馴染む補強と評価できる。',
        '契約面でも合意に達した決着。{roleLabel}としての新天地でのプレーに注目が集まる。',
        'すでにメディカルチェックも問題なく通過。{signingRoleExpectation}'
      ],
      tags: ['#移籍成立', '#補強完了']
    },
    departure_done: {
      openings: [
        '移籍決定。{club} の {player} が {buyer} へ {fee} で加入することで合意。',
        '放出完了。{player} が {club} を離れ {buyer} へ移籍する取引が成立。',
        '市場ニュース。{player} の {buyer} 行きが決着、移籍金は {fee} 規模。',
        '退団決定。{player} が新天地として {buyer} でのプレーを選択した。'
      ],
      reasons: [
        '獲得した {fee} の資金をどう後釜補強へ再投資するかが次の焦点になる。',
        '財政の健全化にも寄与する取引で、強化部は早くも次の候補へ目を向ける。',
        '出場機会とクラブ編成双方のバランスを踏まえた納得の決断と言えるだろう。',
        '{buyer} での活躍を祈りつつ、空いた枠を誰で埋めるか市場に目を凝らしたい。'
      ],
      tags: ['#移籍決定', '#放出情報']
    },
    deadline_alert: {
      openings: [
        'デッドラインデイ大詰め。閉幕まで時間がなく各クラブの交渉が加速中。',
        '市場閉幕のカウントダウン。{club} の補強デスクも最後の動きを見せている。',
        '移籍最終日の最終コーナー。駆け込み登録へ複数案件の調整が続く。',
        'タイムリミット目前。土壇場の電撃ディールへ向け電話回線がフル稼働。'
      ],
      reasons: [
        '条件面のわずかな譲歩を巡る折衝が深夜まで続く見通しで予断を許さない。',
        '主力防衛と最終補強を天秤にかけ、フロントは時間との戦いを強いられている。',
        '玉突き移籍の連鎖が起きる気配もあり、最後まで一秒たりとも目が離せない。',
        '登録期限までに書類が間に合うか、サプライズ発表の有無に注目が集まる。'
      ],
      tags: ['#DeadlineDay', '#移籍最終日']
    }
  },
  media: {
    preseason_preview: {
      openings: [
        'シーズン展望。{gmName} GMと {manager} 監督の新体制は {targetLabel} を掲げて始動した。',
        'プレシーズン取材。{club} は {myTactic} の浸透と補強の最終精査を進めている。',
        '新季プレビュー。{club} のキャンプでは若手起用と主力組の連係強化が焦点だ。',
        '番記者メモ。開幕へ向け {club} のスカッド編成と戦術設計が輪郭を現してきた。'
      ],
      reasons: [
        '移籍市場の残り期間で {pos} などの厚みをどこまで上積みできるかが鍵を握る。',
        '{formation} の噛み合わせが順調なら、開幕ダッシュを決めるポテンシャルは十分だ。',
        '開幕前にフィジカルと戦術規律を仕上げ、長いシーズンを戦い抜く土台を作りたい。',
        'テストマッチでの実験を経て、指揮官が開幕スタメンに誰を選ぶか注目が集まる。'
      ],
      tags: ['#プレシーズン', '#開幕展望']
    },
    match_analysis_xg_win: {
      openings: [
        'データ分析。{opp} 戦 {score} は xG でも {myXg} 対 {oppXg} と内容で上回った。',
        '数値が示す完勝。{opp} 戦の xG は {myXg} 対 {oppXg} で差は {xgDiff}。',
        'マッチレポート。{opp} を {score} で破った一戦は xG {myXg} が光る内容。',
        '戦術レビュー。xG {myXg} を生み出した崩しで {opp} に {score} の勝利。'
      ],
      reasons: [
        '支配率 {myPoss}% の中で {myTactic} が噛み合い、決定機の質と量で圧倒した。',
        '{tacticMatchupNote}',
        '被xG を {oppXg} に抑えた守備規律も見事で、第{rank}位の地力が表れた。',
        '数字の裏付けある勝利で再現性が高く、次節以降も主導権を握れそうだ。'
      ],
      tags: ['#xG分析', '#戦術レビュー']
    },
    match_analysis_xg_upset: {
      openings: [
        '数値と結果にギャップ。{opp} 戦 {score} は xG {myXg} 対 {oppXg} という推移。',
        'スタッツ検証。{score} の {opp} 戦、xG差 {xgDiff} が試合の綾を物語る。',
        '試合分析。{opp} との一戦は xG {myXg} 対 {oppXg} となり課題と収穫が残った。',
        'データ視点。最終スコア {score} の裏で xG は {myXg} 対 {oppXg} を記録した。'
      ],
      reasons: [
        '支配率 {myPoss}% の中でシュート局面の効率性が勝敗を大きく左右した格好だ。',
        '{tacticMatchupNote}',
        '決定力やGKの働きが期待値との差を生んでおり、確率の安定化が課題となる。',
        'スコアに一喜一憂せず、xG が示す兆候を {manager} 監督がどう修正するか注目。'
      ],
      tags: ['#xGレポート', '#試合分析']
    },
    match_analysis_possession_tactic: {
      openings: [
        '戦術レポート。{opp} 戦 {score} のポゼッション率は {myPoss}% 対 {oppPoss}%。',
        'ボール支配の構図。{myTactic} が支配率 {myPoss}% を作り {score} で決着。',
        '中盤の主導権争い。{opp} 戦 {score} は支配率 {myPoss}% の戦術戦となった。',
        'マッチアナリシス。支配率 {myPoss}% と相手の {oppTactic} の相性が鍵だった。'
      ],
      reasons: [
        '{tacticMatchupNote}',
        'どのエリアでボールを握ったかが xG {myXg} 対 {oppXg} の差に直結している。',
        '{formation} の立ち位置の工夫が見えた一方、終盤の運動量配分も問われた。',
        '相手スタイルに応じた柔軟な対応が今後のさらなる躍進を支える。'
      ],
      tags: ['#ポゼッション分析', '#戦術相性']
    },
    cup_analysis: {
      openings: [
        'カップ戦分析。{comp} {opp} 戦 {score} は xG {myXg} 対 {oppXg} となった。',
        'トーナメント戦レビュー。{opp} 戦 {score} は支配率 {myPoss}% の攻防だった。',
        '{comp} の戦術検証。{myTactic} と {oppTactic} が激突し {score} で決着。',
        'カップ戦データ。{opp} 戦の xG 差 {xgDiff} が90分の力学を鮮やかに映す。'
      ],
      reasons: [
        '{tacticMatchupNote}',
        '一発勝負特有の緊張感の中で集中力を切らさず、細部の精度が明暗を分けた。',
        '交代枠の使い方やゲーム終盤の強度管理もカップ戦では極めて大きな意味を持つ。',
        'リーグ戦とは異なるノックアウトの強度を経験したことでチームの幅が広がった。'
      ],
      tags: ['#カップ戦分析', '#xGレビュー']
    },
    euro_analysis: {
      openings: [
        '欧州戦分析。{comp} {opp} 戦 {score} の xG は {myXg} 対 {oppXg} だった。',
        '欧州コンペ検証。{opp} 戦 {score} は支配率 {myPoss}% のハイレベルな一戦。',
        '{comp} 戦術レポート。{myTactic} で挑んだ {opp} 戦は {score} で終了。',
        '欧州舞台のスタッツ。{opp} に対し xG {myXg} を記録した内容を振り返る。'
      ],
      reasons: [
        '{tacticMatchupNote}',
        '欧州各地の異なるスタイルを相手に、攻守の切り替え速度と強度が試された。',
        '移動や過密日程の中で選手層の厚みを活かせるかが今後の欧州戦線の鍵となる。',
        '国際舞台での経験値蓄積はチーム全体の戦術成熟度を一段と引き上げるはずだ。'
      ],
      tags: ['#欧州戦分析', '#戦術レビュー']
    },
    streak_analysis: {
      openings: [
        '順位レビュー。現在 {club} は第{rank}位、勝点{pts}で推移している。',
        'フォーム分析。直近 {streak} 試合のトレンドが第{rank}位の現状を映す。',
        'リーグ展望。第{rank}位の {club} は得失点差 {gd} で重要な局面に入った。',
        '番記者コラム。勝点{pts}で第{rank}位につけるチーム状態に変化が見える。'
      ],
      reasons: [
        '目標の {targetLabel} へ向け、連戦での勝点取りこぼしを防げるかが焦点だ。',
        '攻守の距離感とベンチワークが噛み合えば上位陣とも十分渡り合える。',
        '過密日程のローテーションと決定力の維持が今後の順位を左右しそうだ。',
        '次節の直接対決で流れをさらに強固にできるか、注目の一週間が始まる。'
      ],
      tags: ['#順位分析', '#フォームチェック']
    },
    injury_impact: {
      openings: [
        '懸念材料。{club} の {player} が負傷で約 {injuryWeeks} 週間の離脱見込み。',
        '痛手の離脱。{pos} の {player} が約 {injuryWeeks} 週間起用困難となった。',
        '負傷レポート。{player} の {injuryWeeks} 週間離脱は指揮官のプランに影響か。',
        '戦術的課題。{player} 不在の約 {injuryWeeks} 週間をどう乗り切るか注目。'
      ],
      reasons: [
        '{pos} の穴を既存メンバーで埋めるのか、配列の微調整に踏み切るのか判断が問われる。',
        '控えや若手にとっては大抜擢の好機であり、強度の維持が最大のポイントだ。',
        '過密日程の中で主軸を欠く期間のチームやり繰りが目標達成の分岐点になる。',
        '次節の先発イレブンで {manager} 監督がどんな代役を起用するか注視したい。'
      ],
      tags: ['#怪我情報', '#戦術影響']
    },
    manager_pressure: {
      openings: [
        '指揮官への視線。{manager} 監督の信頼度 {trust}% に周囲の注目が集まる。',
        '内情分析。第{rank}位の現状を受け {manager} 体制の評価が揺れ動いている。',
        'クラブレポート。ボード評価 {boardConf}% と監督信頼度 {trust}% が重要な局面。',
        'ベンチの空気。目標の {targetLabel} を巡り {manager} 監督の采配が問われる。'
      ],
      reasons: [
        'ロッカールームの求心力を保つためにも、次節は内容と結果の両方が欲しい。',
        '掲げる {myTactic} の理想と現実の勝点ギャップをどう埋めるか手腕が試される。',
        'フロントとの意思疎通を整え、チーム全員で同じ方向を向けるかが鍵だ。',
        '雑音を振り払うにはピッチでの勝利が一番。次節の采配が試金石になる。'
      ],
      tags: ['#監督評価', '#クラブ分析']
    },
    signing_eval: {
      openings: [
        '補強評価。{club} に{roleLabel}枠として加わった {player} の役割に注目が集まる。',
        '移籍評。{pos} の {player} 獲得は戦術面と編成バランスから見て理にかなった動きと言える。',
        '新戦力分析。{player} の加入が {club} のシステムと選手層に何をもたらすか注目。',
        '強化部評価。{player} の確保は目標の {targetLabel} へ向けた的確な動きだ。'
      ],
      reasons: [
        '{signingPhrase}。既存選手との競争もチームにとって大きなプラスになる。',
        '{myTactic} との相性が良く、{signingRoleExpectation}',
        '財務規律を守りつつ的確に編成の穴を補ったフロントの交渉手腕が光った。',
        '与えられた{roleLabel}の役割をどこまでこなせるか、ピッチでの働きに注目したい。'
      ],
      tags: ['#補強評価', '#新戦力分析']
    }
  },
  fan: {
    quick_preseason: {
      lines: [
        'いよいよ新シーズン始まる感じしてきた、楽しみすぎる',
        '{manager} 監督の戦術が開幕でどうハマるかワクワクするわ',
        'キャンプでの {player} の動き良さそうで期待しかない',
        '今シーズンの目標 {targetLabel} 達成に向けて準備万端だな',
        '早く新しいユニフォーム着てスタジアム行きたい！',
        '若手もキャンプ帯同してて誰がブレイクするか楽しみ',
        '夏市場でピンズドの補強来てくれたら最高なんだが',
        '開幕戦のスタメン予想するだけで時間溶けるわこれ',
        'WCTやテストマッチでケガ人だけ出ないよう祈ってる',
        '今期の {myTactic} がどこまで通用するか早く見たい！',
        '新体制の雰囲気めっちゃ良さそうで開幕待ちきれない',
        'オフの静けさ終わってそろそろサッカーの季節だな！'
      ],
      tags: ['#開幕待ち', '#プレシーズン']
    },
    preseason_hype: {
      openings: [
        '新シーズン開幕が近づいてきてテンション上がってきた！',
        'プレシーズンのトレーニング見てると期待感しかないわ',
        '{gmName} GMと {manager} 監督の新体制、初年度から楽しみだな',
        '今シーズンの目標 {targetLabel} に向けていい準備できてる感じある'
      ],
      closings: [
        '今のうちにスカッドの穴を埋めて、開幕ダッシュ決めたいところ！',
        '{player} をはじめ主力の仕上がりが良さそうで開幕戦が待ちきれない。',
        '戦術の {myTactic} がしっかり浸透してきてるのも好材料だね！',
        'サポーターも開幕戦に向けて気持ち高めていくぞ！'
      ],
      tags: ['#プレシーズン', '#新シーズン']
    },
    quick_cup_win: {
      lines: [
        '{comp} 突破きたあああ！！トーナメント勝つの気持ちいい！',
        '一発勝負で {opp} に {score} 勝ちはシビれたわ！',
        '今日の {posTitle} の活躍で次のラウンド掴み取ったな',
        'トーナメント戦の集中力エグかった、次も勝とうぜ！',
        'カップ戦優勝まであと少し見えてきたぞこれ！',
        '激闘の {score} 勝利！選手たち本当にお疲れさま！',
        'ノックアウト方式は勝った瞬間の爆発力が違うわ最高！',
        '次のラウンドの組み合わせ誰と当たるか楽しみすぎる！'
      ],
      tags: ['#カップ戦突破', '#勝利']
    },
    quick_cup_loss: {
      lines: [
        '{comp} 敗退は悔しすぎる…一発勝負は厳しいな',
        '{opp} に {score} かぁ…カップ戦もっと上まで行きたかった',
        '悔しいけどここで敗退、残りの公式戦に全部ぶつけよう',
        '惜しい場面多かっただけにトーナメント敗退は痛いなぁ',
        '切り替えて週末のリーグ戦に集中するしかないか…',
        'よく戦ったよ、この悔しさを次の試合へ繋げてくれ'
      ],
      tags: ['#カップ戦', '#切り替え']
    },
    cup_win: {
      openings: [
        '{comp} {opp} 戦 {score} で勝利！次ラウンド進出決定！！',
        'トーナメントの {opp} 戦を {score} で突破したぞ！',
        'きたあああ！{opp} 撃破で {comp} 次のステージへ！',
        '一発勝負のプレッシャー跳ね返して {score} 勝ちは最高すぎ！'
      ],
      closings: [
        '{posTitle} の {player} がマジで頼もしかった。カップ戦タイトル狙っていこう！',
        'xG {myXg} 対 {oppXg} で内容も上回ってたし自信になる白星だね。',
        '選手たちの最後まで走り抜く姿勢に感動した。次のラウンドも全力応援！',
        'タイトルにまた一歩近づいたな、このまま頂点まで駆け上がろうぜ！'
      ],
      tags: ['#カップ戦突破', '#次も勝つ']
    },
    cup_loss: {
      openings: [
        '{comp} {opp} 戦は {score} で敗戦…大会敗退は本当に悔しい',
        'うわ {opp} に {score} でカップ戦ここで終わりかぁ…',
        'タイトル狙ってただけに {comp} での {score} 敗戦は痛すぎる',
        'フルタイム {score}。トーナメントの厳しさを味わったな'
      ],
      closings: [
        'チャンスはあっただけに惜しい一戦。悔しさを次に繋げるしかない！',
        '過密日程の負担は減るから、残りの戦いに全集中して巻き返そう！',
        '選手は最後まで諦めてなかったよ。切り替えて次の試合へ！',
        'この敗戦から学んで、次はもっと勝負強いチームになって戻ってきてくれ。'
      ],
      tags: ['#カップ戦', '#切り替え']
    },
    quick_euro_win: {
      lines: [
        '欧州の舞台で {opp} に {score} 勝利とか最高すぎる！！',
        '{comp} 勝ったあああ！欧州ナイトは格別だわ！',
        '強敵 {opp} 相手に {posTitle} が大活躍で痺れた！',
        '{score} で欧州戦勝利、このチームの底力を見せつけたな！',
        'アウェイでもホームでも欧州で戦えるの誇らしすぎる！',
        'いやー {comp} の雰囲気と勝利の味はたまらんね！'
      ],
      tags: ['#欧州コンペ', '#勝利']
    },
    quick_euro_draw: {
      lines: [
        '欧州の {opp} 相手に {score} ドローは悪くない結果！',
        '{comp} {score} かぁ、あと一歩で勝ち切れそうだったな',
        '強豪 {opp} と互角に渡り合えてたの自信になるわ',
        '欧州戦での {score} 引き分け、次戦に繋がる粘りだった！'
      ],
      tags: ['#欧州コンペ', '#激闘']
    },
    quick_euro_loss: {
      lines: [
        '欧州の壁は厚かったか…{opp} に {score} で敗戦',
        '{comp} {score} は悔しいな、強豪相手に決定力の差が出た',
        '欧州コンペで {opp} に敗戦…次戦でのリベンジに期待！',
        'この悔しさを欧州の次の試合にぶつけてくれ！'
      ],
      tags: ['#欧州コンペ', '#次戦必勝']
    },
    euro_win: {
      openings: [
        '{comp} {opp} 戦を {score} で勝利！欧州の夜に最高の歓喜！！',
        '強敵 {opp} を {score} で撃破！欧州コンペで大きな白星だ！',
        'きたあああ！欧州の舞台で {club} が {score} の見事な勝利！',
        '{opp} 相手に内容でも堂々と渡り合って {score} 勝ちは誇らしい！'
      ],
      closings: [
        'xG {myXg} 対 {oppXg} で強豪相手にも通用してるし、{praisePhrase}のも凄すぎ！',
        '過密日程だけど欧州コンペの勝利はチームを一気に勢いづけるよね！',
        '{posTitle} の {player} が国際舞台でも別格の存在感を見せてくれた。',
        'このまま欧州戦線でも上を目指して、歴史に残る快進撃を見せてくれ！'
      ],
      tags: ['#欧州コンペ', '#歴史的勝利']
    },
    euro_draw: {
      openings: [
        '{comp} {opp} 戦は {score} のドロー。欧州の強豪相手に大健闘だ！',
        '強敵 {opp} と {score} の引き分け、白熱した90分だったなぁ',
        '欧州の舞台で {score} の痛み分け。あと1点取れれば完璧だった！',
        '{comp} の {opp} 戦 {score}。敵地でも臆せず戦えてたね'
      ],
      closings: [
        'xG {myXg} 対 {oppXg} の接戦を最後まで集中切らさず乗り切ったのが大きい！',
        '過密日程の中でしっかり結果を残せたし、次の欧州戦に繋がる1ポイントだね。',
        '強豪相手に手応え掴めたはず、ホームでまた爆発してくれると信じてる！',
        '選手たちお疲れさま！週末へ向けてしっかりリカバリーしてほしい。'
      ],
      tags: ['#欧州コンペ', '#激闘']
    },
    euro_loss: {
      openings: [
        '{comp} {opp} 戦は {score} の黒星…さすがに欧州の強豪は手強かったな',
        'うわ {opp} に {score} で敗戦か、欧州コンペは一瞬の隙を突かれるね',
        '{comp} で {score}。強度の高い相手に押し切られちゃったな…',
        '欧州の舞台で悔しい {score} 敗戦。でもまだ終わりじゃない！'
      ],
      closings: [
        'xG {myXg} 対 {oppXg} の差をどう埋めるか、この経験がチームを強くするはず。',
        '強豪との真剣勝負で得た課題を糧に、次の対戦では必ずやり返そう！',
        '落ち込んでる暇はない、まずは次の公式戦で勝利を取り戻して流れを変えよう！',
        '厳しい試合だったけど最後まで走った選手たちを信じて応援し続けるぞ。'
      ],
      tags: ['#欧州コンペ', '#リベンジへ']
    },
    quick_win: {
      lines: [
        '{opp} に {score} 勝ち最高すぎる！！',
        '今日の {posTitle} の活躍で勝点3拾ったようなもん',
        '{player} がマジで効いてた、ナイスゲーム！',
        '{score} 快勝で今夜の飯がうまいわ',
        '選手全員最後まで走り切ってくれてありがとう！',
        'スタジアムの雰囲気えぐかった、現地組お疲れさま！',
        'これで第{rank}位か、夢が広がるなぁ',
        '文句なしの白星！次の試合も頼むぞ',
        '今日の球際の強さ見てて痺れたわ',
        'この勝ち方はチームにデカい自信つくはず',
        '{myTactic} が完全にハマってたな今日！',
        'いやー良い週末になった、ハイライト見返すわ'
      ],
      tags: ['#ナイスゲーム', '#勝利']
    },
    quick_draw: {
      lines: [
        '{opp} 戦 {score} かぁ、あと一歩だったなぁ',
        '負けないのは大事だけどホームなら勝ちたかった',
        '内容悪くなかっただけに {score} ドローは少し惜しい',
        'まあアウェイで勝点1持ち帰れたなら悪くないか',
        '{player} は今日も安定して良かったね',
        '最後もう1点押し込めてたら完璧だったんだけどな',
        '連戦の疲れ見えてたし、勝点1をポジティブに捉えよう',
        '決定機作れてたから次節こそ決め切ってくれ！',
        'お互いに譲らない締まった90分だったわ',
        '切り替え！次勝てばこの勝点1が活きてくるはず'
      ],
      tags: ['#勝点1', '#次戦必勝']
    },
    quick_loss: {
      lines: [
        '{opp} に {score} はキツすぎる…ため息しか出ない',
        'うーん、今日の入り方はちょっと軽すぎたな',
        'さすがにそろそろ危機感持って立て直してほしい',
        '決定機決めきれないとこういう展開になるよな…',
        '切り替えの遅さがずっと直ってないのが心配だ',
        '悔しいけど見捨てるわけにはいかん、次頼むぞ',
        '後半の交代もう1手早ければ変わってたかもなぁ',
        '連戦キツいのはわかるけど、気持ち見せてほしかった',
        'この敗戦をどう次に繋げるか監督の修正力次第だ',
        '悔しくて寝れん…次節で倍返ししてくれ'
      ],
      tags: ['#切り替え必須', '#次こそ勝利']
    },
    quick_signing: {
      lines: [
        '{player} 獲得きたあああ！待ってたぞ！',
        '{signingPhrase}、フロントいい仕事したな！',
        '{player} ユニフォーム即買い確定だわこれ',
        'まさか {player} 取れるとは…テンション爆上がり',
        'ずっと欲しかったポジションに {posTitle} 来てくれた！',
        '早くピッチで躍動する {player} が観たい！',
        '{club} ようこそ {player}！暴れてくれ！',
        '今ウィンドウで一番嬉しいニュースきたわ！',
        'この補強でスタメン争い一気に激しくなりそう',
        '週末の試合からいきなりメンバー入りあるかな？'
      ],
      tags: ['#新加入', '#歓迎']
    },
    quick_signing_depth: {
      lines: [
        '{player} 加入か、{roleLabel}として選手層が厚くなるの助かるな',
        '{signingPhrase}。長いシーズン考えたらこういう補強が効いてくる',
        'ベンチに {player} みたいな控えがいると安心感が違うわ',
        '{club} ようこそ {player}！カップ戦や連戦でしっかり頼むぞ',
        '過密日程の保険として {pos} の {player} を押さえたのは堅実だな',
        '派手さはないけどフロントがいい仕事した感ある、{player} 期待してる',
        '{roleLabel}枠で {player} を連れてこられたのは編成的に大きい',
        'まずは途中出場やカップ戦からアピールしてほしいな {player}！'
      ],
      tags: ['#新加入', '#選手層強化']
    },
    quick_chatter: {
      lines: [
        '次の試合まで長すぎる、早くキックオフ来てくれ',
        '練習風景の写真見てたらチーム雰囲気良さそうだな',
        '最近 {player} のコンディションめちゃくちゃ良さそう',
        '今シーズンの目標 {targetLabel} 絶対達成したいね',
        '他チームの補強ニュース見てるとソワソワするわ',
        '若手の台頭も増えてきてスカッド層が厚くなってきた',
        'アウェイ遠征行くサポのみんな気をつけてな！',
        '次のスタメン予想するの楽しすぎる時間',
        '怪我人ゼロで終盤戦迎えられるよう祈るばかり',
        '今期のうちの {myTactic}、観てて普通に面白いんだよな',
        '選手たちのロッカールームの空気良さそうで安心するわ',
        '今度の試合は新加入組の起用あるか楽しみすぎる'
      ],
      tags: ['#日常', '#応援']
    },
    win_praise: {
      openings: [
        '{opp} 戦 {score} で勝利！内容も文句なしだった！',
        '{comp} で {opp} を {score} 撃破はデカすぎる！',
        'きたあああ！{opp} 相手に {score} で勝点3ゲット！',
        '{score} の快勝、今日は全員の気迫が違ったな！'
      ],
      closings: [
        'xG {myXg} 対 {oppXg} で圧倒してるし、{praisePhrase}のも最高すぎ。',
        '{posTitle} の {player} がマジで別格だった。この調子で連勝頼む！',
        '支配率 {myPoss}% で主導権握れたのが大きい。今夜は祝杯だ！',
        'これで第{rank}位。目標 {targetLabel} へこのまま突っ走ろう！'
      ],
      tags: ['#最高の結果', '#次も勝つ']
    },
    draw_react: {
      openings: [
        '{opp} 戦は {score} ドロー。あと1点遠かったなぁ…',
        '{comp} {opp} 戦は {score} で痛み分けか',
        'フルタイム {score}。勝点1は拾ったけど悔しさもあるな',
        '{opp} と {score}。どっちに転んでもおかしくない激戦だった'
      ],
      closings: [
        'xG {myXg} 対 {oppXg} だからチャンスは作れてた。次節は決め切ろう！',
        '{player} の動きは良かったし、過密日程の中でよく粘った方だと思う。',
        '支配率 {myPoss}% 握れた時間帯にもう少し精度があれば勝ててたはず。',
        '負けなかったことをプラスに捉えて、週末こそ勝点3取りにいこう！'
      ],
      tags: ['#試合感想', '#次戦必勝']
    },
    loss_frustration: {
      openings: [
        '{opp} に {score} で敗戦は正直かなり堪えるな…',
        'いや {score} かよ…せっかくのチャンスを逃しすぎだわ',
        'また勝点落としたのか。{opp} 戦 {score} は重すぎる',
        '{comp} で {opp} に {score}。そろそろ目を覚ましてくれ'
      ],
      closings: [
        'xG {myXg} 対 {oppXg} の時点で内容面から立て直さないと厳しそう。',
        'これで第{rank}位。スタメンも戦い方も思い切ってテコ入れすべきでは？',
        '支配率 {myPoss}% でもゴール前に迫れないなら意味がないんだよな…。',
        '批判はしたくないけど次は気迫見せてくれ。頼むから切り替えて！'
      ],
      tags: ['#立て直し急務', '#厳しい現実']
    },
    manager_criticism: {
      openings: [
        '正直 {manager} 監督の采配には疑問が湧いてきてる…',
        '最近の選手起用と交代策、納得いかないサポ多いと思う',
        '{myTactic} にこだわりすぎて相手に対策されてないか？',
        '{formation} が詰まってる時にベンチが動かないの辛い'
      ],
      closings: [
        '目標の {targetLabel} を追うなら柔軟なプランBを見せてほしいのが本音。',
        '信頼度 {trust}% の噂もあるし、ピッチ上の迷いが選手にも出てる気がする。',
        '意地を張るより勝てる現実的なサッカーにシフトしてほしいんだよな…。',
        '次の試合で批判を覆すような会心の采配を見せてくれよ、頼む！'
      ],
      tags: ['#采配疑問', '#戦術見直し']
    },
    manager_backing: {
      openings: [
        '{manager} 監督になってからサッカーが本当に面白い！',
        '{formation} での {myTactic}、観ててマジでワクワクするわ',
        '{manager} 監督の戦術落とし込みと掌握術が凄すぎる',
        '今のチームの一体感は間違いなく {manager} 監督のおかげ'
      ],
      closings: [
        '目標の {targetLabel} へ向けて、選手の良さを引き出す起用が絶妙なんだよな。',
        '試合中の微調整も的確で、ベンチにいるだけで安心感が段違い。',
        '若手とベテランのバランスが良くてチーム全体が好循環に入ってる！',
        '監督を信じてどこまでもついていくぞ！このまま突き進もう！'
      ],
      tags: ['#監督最高', '#一体感']
    },
    player_praise: {
      openings: [
        '最近の {player}、完全にチームの {posTitle} として無双してる',
        '今日の {player} は本当に別格。{praisePhrase}！',
        'うちの #{squadNo} {player}、安定感がとんでもないわ',
        '{player} がピッチにいるだけで安心感がまるで違うんだよな'
      ],
      closings: [
        'このクオリティを毎週見せてくれるのが本当に頼もしすぎる！',
        '今のチームを支えてる {player} の存在がデカすぎるよな。',
        '怪我だけは気をつけて、このままシーズン最後まで走り切ってくれ！',
        '次の試合でも {player} の圧巻のプレーが見られるの楽しみにしてる！'
      ],
      tags: ['#ナイスプレー', '#主力活躍']
    },
    oshi_praise: {
      openings: [
        '推しの {player} がやってくれた！本当に誇らしすぎる！！',
        '{player} のプレー最高すぎて言葉が出ないわ…！',
        '今日の {player}、サポ全員が惚れ直すレベルの完璧な仕事だった！',
        'また {player} に惚れ直す試合が増えた、応援しててよかった！'
      ],
      closings: [
        'しかも {praisePhrase} とか、自慢の {posTitle} すぎるでしょ！',
        '常にチームのために走り切る姿勢が世界一かっこいいです！',
        '怪我なくずっとピッチに立ち続けてほしい。次も全力応援！',
        'おいしいもの食べてゆっくり休んでね！本当にありがとう！'
      ],
      tags: ['#推し選手', '#全力応援']
    },
    form_top_praise: {
      openings: [
        '最近の {player} のキレが別格すぎる…完全に絶好調モードに入ったな',
        '今の {player} は本当に手がつけられない。動きの鋭さが段違いだ！',
        'このところの {player}、自信に満ち溢れてて毎試合ワクワクさせてくれる',
        '絶好調の {player} がピッチに立つと、チームの推進力が一気に上がるな'
      ],
      closings: [
        'この好調をキープできれば、次節もスタメン確定で間違いなし！',
        '試合を重ねるごとにプレーが研ぎ澄まされてる。今が一番乗ってる時期だ！',
        '怪我だけには気をつけて、このままチームの勝利を引っ張ってくれ！',
        '調子の良さが数字にもプレーにもしっかり出てる。次も期待しかない！'
      ],
      tags: ['#絶好調', '#好調キープ']
    },
    form_slump_worry: {
      openings: [
        'ここ数試合の {player}、少しリズムを崩してるように見えるのが気がかり…',
        '{player} は実力者だけに、今の不調から早く抜け出してほしいところ',
        '最近の {player}、ちょっと疲れや迷いが出てるのか本来のキレが見られないな',
        '期待が大きい分、ここ最近の {player} の停滞ぶりは少し心配になる…'
      ],
      closings: [
        '一度ベンチでリフレッシュさせたり、起用法を工夫して立て直したい局面かも。',
        'きっかけ1つでまた爆発できる選手なのは分かってる。次節の奮起に期待！',
        'こういう時期をどう乗り越えるかもGM・監督の腕の見せ所だな。応援してるぞ！',
        '無理させすぎず、本来のパフォーマンスを取り戻せるようサポートしてほしい。'
      ],
      tags: ['#奮起期待', '#立て直し']
    },
    injury_worry: {
      openings: [
        '{player} が怪我で約 {injuryWeeks} 週間離脱って痛すぎる…',
        'うわ {player} 離脱マジかよ…復帰まで {injuryWeeks} 週間か',
        'この大事な時期に {posTitle} の {player} 離脱は厳しすぎる',
        '{injuryWeeks} 週間も {player} なしで戦うのか…心配だなぁ'
      ],
      closings: [
        '替えが効かない存在だけど、控えと若手が奮起して守り抜くしかない！',
        'まずは焦らずしっかり治してくれ！万全で戻るの待ってるぞ {player}！',
        'こういう時こそ総力戦！チーム全員でこのピンチを乗り越えよう！',
        '復帰戦のピッチに立った時はスタジアム総立ちで迎えたい。'
      ],
      tags: ['#早期回復祈願', '#総力戦']
    },
    contract_worry: {
      openings: [
        '{player} の契約残り {contractYears} 年って本当？早く延長してくれ！',
        '{player} の契約更新まだかな…他クラブに狙われないかソワソワする',
        '頼む {gmName} GM、{player} だけは絶対に引き留めてくれよ！',
        '契約残 {contractYears} 年の {player}、早く長期契約の公式発表が見たい'
      ],
      closings: [
        'ピッチ上の貢献見たら絶対手放せない {posTitle} だし、最優先で動いて！',
        'せっかくチームに馴染んだ主力がタダ同然で抜けたら痛すぎるよな…。',
        '公式から契約更新のお知らせが出るまで毎日TL張り付くわこれ！',
        'ずっと {club} のユニフォームを着続ける姿を見せてくれ {player}！'
      ],
      tags: ['#契約更新希望', '#残留祈願']
    },
    signing_react: {
      openings: [
        '{player} の {club} {dealText}が正式決定！{roleLabel}枠としての加入だな',
        '{pos} に {player} が来てくれたの嬉しいな、編成のバランス良くなりそう',
        'ついに {player} 獲得がまとまったか！{gmName} GMとフロントお疲れ様',
        '{player} の{dealText}発表きた！{manager} 監督がどう起用するか楽しみ'
      ],
      closings: [
        '{signingPhrase}。シーズン通してしっかり力を貸してほしい！',
        '{signingRoleExpectation} ピッチでのプレーを早く観たいな。',
        'まずはチームに馴染んで、目標の {targetLabel} 達成に貢献してくれ！',
        'ポジション争いもいい刺激になりそうだし、ようこそ {club} へ！'
      ],
      tags: ['#新加入', '#補強完了']
    },
    transfer_hype: {
      openings: [
        'TLで見た {player} 獲得の噂、もし実現したら激アツすぎない！？',
        '{club} が {player} に動いてるってマジ？ハイライト見始めたわ',
        '{player} がターゲット入りって聞いて市場への期待値が一気に上がった！',
        '移籍アカウントが {player} と {club} の名前出してて寝れん！'
      ],
      closings: [
        '{signingPhrase}し、監督のサッカーにも絶対フィットするはず！',
        '金額 {fee} 前後なら本気で取りにいってほしい。交渉頼む {gmName} GM！',
        '実現したら目標の {targetLabel} どころかさらに上も狙える戦力になるぞ！',
        '続報まだか！合意の報が流れてくるの楽しみにして待ってる！'
      ],
      tags: ['#移籍噂', '#補強期待']
    },
    other_club_react: {
      openings: [
        '他会場の結果見たけど {otherClub} も第{otherRank}位でしぶとく勝点伸ばしてるな',
        '{otherClub} が勝点 {otherPts} まで積んできてるし、上位争い全然気が抜けないわ',
        'ライバルの {otherClub} の動向も気になるな、現在第{otherRank}位か',
        '週末の {otherClub} 戦の結果次第で順位表がガラッと動きそう'
      ],
      closings: [
        'よそを気にしても仕方ないけど、直接対決までに差を広げておきたいね。',
        'うちが第{rank}位からさらに上を狙うなら取りこぼし厳禁だわこれ。',
        '今シーズンのリーグ戦ほんと混戦で毎週順位表見るのが楽しい！',
        'まずは目の前の試合で勝点3を積み上げるのみ！'
      ],
      tags: ['#順位争い', '#他会場']
    },
    rival_win: {
      openings: [
        '{club} やっぱ勝負強いな…うちも勝点取れそうだっただけに悔しい',
        '{club} に {oppScoreLine} で負けかよ、あと一歩食らいつけたのに',
        '{club} 相手で {oppScoreLine}。決定力の差にやられた感じだわ',
        '悔しいけど今日の {club} は手強かったな…'
      ],
      closings: [
        'チャンスは作れてたし、次の直接対決ではホームで絶対リベンジする！',
        '悔しい敗戦だけど下を向いてる暇はない。次節切り替えて勝とうぜ！',
        '選手たちは最後まで走ってた。この悔しさを次の試合にぶつけてくれ！',
        'この借りはシーズン後半戦の対戦で必ず返してやるからな！'
      ],
      tags: ['#次戦リベンジ', '#切り替え']
    },
    rival_draw: {
      openings: [
        '{club} 相手に {oppScoreLine} ドロー！熱い90分だったな',
        '{oppScoreLine} の引き分けか、{club} から勝点1なら悪くないでしょ',
        'あと少しで {club} に勝てそうだっただけに {oppScoreLine} はちょい惜しい',
        '強敵 {club} に対して {oppScoreLine} で渡り合えたのは誇らしい！'
      ],
      closings: [
        '粘り強く守って勝点1持ち帰れたのは大きい。次節は勝点3いこう！',
        '選手全員ナイスファイト！この流れを次の勝利に繋げてくれ！',
        'うちの長所もしっかり出せた試合だった。ここから順位上げてこうぜ！',
        'お互いに好ゲームだったわ。また次の対戦が楽しみだ！'
      ],
      tags: ['#勝点1', '#激闘']
    },
    rival_loss: {
      openings: [
        'きたあああ！{club} に {oppScoreLine} で勝ったぞおお！！',
        '{club} を {oppScoreLine} で撃破！痛快すぎて最高の週末だわ！',
        'っしゃあ！{club} 相手の勝点3はデカすぎる！スコア {oppScoreLine}！',
        '文句なしの {oppScoreLine}！チーム一丸で {club} 食ったのは熱すぎる！'
      ],
      closings: [
        '戦術ドンピシャで相手の良さを消せてた！今夜は最高のお酒が飲めるぞ！',
        '選手も監督も本当にありがとう！これだからサポーターはやめられん！',
        'この勝利で勢いづいたな、次の試合もこのまま勝ちまくろうぜ！',
        '格上相手の会心ゲーム、全員に拍手を送りたい気分だ！'
      ],
      tags: ['#金星', '#最高の週末']
    },
    ob_commentary: {
      openings: [
        'OBとして今の {club} を見ているが、ピッチ上の規律が素晴らしい。',
        'かつて自分が戦った時代を思い出すような熱量が戻ってきたな。',
        'スタジアムの熱気を見れば {club} が正しい方向へ進んでいるとわかる。',
        '現役時代から見ても、今日の戦いはクラブの伝統に恥じない内容だった。'
      ],
      closings: [
        '球際の激しさと仲間を助ける基本が徹底されているチームは崩れない。',
        '若手とベテランの刺激し合う姿は、クラブにとって何よりの財産だ。',
        'サポーターの変わらぬ後押しがあれば、このチームはもっと強くなれる。',
        '次節もクラブの誇りを胸に、ピッチで全力を尽くしてほしいね。'
      ],
      tags: ['#OB視点', '#クラブの誇り']
    }
  }
};

// ==========================================================================
// Phase 4B: GM名声ランク ＆ 長期チャレンジ実績カタログ（28項目）
// ==========================================================================
const GM_RANK_TIERS = [
  { id: 'rookie', minPts: 0, title: '新人GM', badge: 'RANK I', colorClass: 'text-muted' },
  { id: 'rising', minPts: 120, title: '気鋭のフロント', badge: 'RANK II', colorClass: 'accent-cyan' },
  { id: 'established', minPts: 300, title: '実力派GM', badge: 'RANK III', colorClass: 'accent-green' },
  { id: 'mastermind', minPts: 600, title: '敏腕ディレクター', badge: 'RANK IV', colorClass: 'accent-green' },
  { id: 'architect', minPts: 1000, title: '常勝の設計者', badge: 'RANK V', colorClass: 'accent-gold' },
  { id: 'maestro', minPts: 1600, title: '欧州の巨匠', badge: 'RANK VI', colorClass: 'accent-gold' },
  { id: 'legend', minPts: 2500, title: '殿堂入りレジェンド', badge: 'LEGEND', colorClass: 'ovr-tier-elite' }
];

const GM_ACHIEVEMENTS_CATALOG = [
  // 偉業（旧トロフィールームの偉業プレートを統合）
  { id: 'domestic_double', category: '偉業', name: '国内二冠', desc: '同一シーズンに1部リーグと国内カップを制覇する', pts: 160 },
  { id: 'season_treble', category: '偉業', name: 'シーズン三冠', desc: '同一シーズンに公式タイトルを3冠以上獲得する', pts: 300 },
  { id: 'unbeaten_league', category: '偉業', name: '無敗優勝', desc: 'リーグ戦を無敗（0敗）で制覇する', pts: 280 },
  { id: 'euro_sweep', category: '偉業', name: '欧州三大会制覇', desc: 'ECT・EPC・ECS の全3大会を獲得する', pts: 350 },
  { id: 'eng_pyramid', category: '偉業', name: 'イングランド下剋上', desc: 'ENG-D3 または D4 と ENG-D1 の両方を制覇する', pts: 260 },
  { id: 'five_nations_d1', category: '偉業', name: '欧州五大リーグ完全制覇', desc: 'ENG・ESP・ITA・GER・FRA の全1部リーグを制覇する', pts: 500 },

  // チーム記録・昇格再建
  { id: 'league_three_peat', category: '記録', name: '王朝樹立（D1三連覇）', desc: '1部リーグで3シーズン連続優勝を達成する', pts: 220 },
  { id: 'points_90_plus', category: '記録', name: '圧倒的覇者', desc: 'D1で勝点90以上を記録する', pts: 140 },
  { id: 'first_promotion', category: '再建', name: '昇格の立役者', desc: '下部ディビジョンから上位リーグへ昇格する', pts: 80 },
  { id: 'underdog_survival', category: '再建', name: '残留請負人', desc: '目標16位以下のシーズンで残留を達成する', pts: 80 },

  // 育成・殿堂
  { id: 'youth_scorer', category: '育成', name: 'アカデミーの星', desc: 'ユース出身選手がクラブ通算20得点以上を記録する', pts: 90 },
  { id: 'homegrown_core', category: '育成', name: '育成の名門', desc: 'ユース出身選手を5名以上トップチームに定着させる', pts: 100 },
  { id: 'club_legend_150', category: '殿堂', name: 'クラブの象徴', desc: '通算150試合以上出場のレジェンドを輩出する', pts: 120 },
  { id: 'retired_number_honor', category: '殿堂', name: '永遠の背番号', desc: '功労選手の背番号を永久欠番に認定する', pts: 100 },
  { id: 'golden_boot_club', category: '個人賞', name: '得点王輩出', desc: '自クラブからリーグ得点王を輩出する', pts: 90 },
  { id: 'mvp_club', category: '個人賞', name: '年間MVP輩出', desc: '自クラブからリーグ年間MVPを輩出する', pts: 110 },

  // 財務・経営
  { id: 'profit_tycoon', category: '経営', name: '盤石の財政基盤', desc: '総資金 £200M（€200M）以上を達成する', pts: 100 },
  { id: 'transfer_merchant', category: '経営', name: '移籍市場の魔術師', desc: 'キャリア累計の選手売却益が £150M（€150M）に到達する', pts: 120 },
  { id: 'full_facility_max', category: '経営', name: '世界最高峰のインフラ', desc: 'スタジアム・練習施設・スカウト網をすべてLv.10にする', pts: 180 },
  { id: 'supporters_100k', category: '経営', name: '熱狂のサポーター', desc: 'クラブのサポーター数を10万人以上にする', pts: 90 },

  // キャリア・旅路
  { id: 'veteran_10_seasons', category: 'キャリア', name: '10年の軌跡', desc: 'GMとして通算10シーズンを指揮する', pts: 100 },
  { id: 'veteran_25_seasons', category: 'キャリア', name: '四半世紀の名将', desc: 'GMとして通算25シーズンを指揮する', pts: 220 },
  { id: 'two_country_champ', category: 'キャリア', name: '国境を越えた名将', desc: '異なる2ヵ国の1部リーグ（D1）で優勝を達成する', pts: 220 },
  { id: 'multi_club_journey', category: 'キャリア', name: '旅する敏腕GM', desc: 'キャリア通算で3つ以上の異なるクラブを指揮する', pts: 140 }
];

// ==========================================================================
// Phase 4C: 長期プレステージ投資（クラブミュージアム・レジェンド銅像・海外提携クラブ）
// ==========================================================================
const CLUB_MUSEUM_LEVELS = [
  { level: 0, name: '未建設', cost: 0, merchPct: 0, fanCapBonus: 0, desc: 'クラブの歴史・トロフィーを展示する常設ミュージアムを建設できます。' },
  { level: 1, name: 'メモリアルギャラリー', cost: 8000, merchPct: 3, fanCapBonus: 2000, desc: '物販効率 +3%・ファン上限 +2,000・トロフィー来場ボーナス' },
  { level: 2, name: 'ヘリテージ・ホール', cost: 14000, merchPct: 6, fanCapBonus: 4000, desc: '物販効率 +6%・ファン上限 +4,000・トロフィー来場ボーナス' },
  { level: 3, name: 'クラブ・ミュージアム', cost: 22000, merchPct: 9, fanCapBonus: 6000, desc: '物販効率 +9%・ファン上限 +6,000・トロフィー来場ボーナス' },
  { level: 4, name: '殿堂エクスペリエンス棟', cost: 32000, merchPct: 12, fanCapBonus: 8000, desc: '物販効率 +12%・ファン上限 +8,000・トロフィー来場ボーナス' },
  { level: 5, name: '世界最高峰フットボール殿堂', cost: 44000, merchPct: 15, fanCapBonus: 10000, desc: '物販効率 +15%・ファン上限 +10,000・トロフィー来場ボーナス最大' }
];

const LEGEND_STATUE_CONFIG = {
  maxStatues: 5,
  costsByIndex: [15000, 17000, 19000, 22000, 25000],
  fanCapBonusPerStatue: 2500,
  minApps: 150,
  minGoals: 100
};

const SATELLITE_CLUB_REGIONS = [
  {
    id: 'south_america',
    name: '南米',
    partnerName: '南米アカデミー',
    annualFee: 11000,
    merchPct: 3,
    youthPotBonus: 3,
    matchScoutRegions: ['south_america', 'brazil', 'argentina'],
    shortTag: '南米POT +3 · 物販 +3%'
  },
  {
    id: 'europe_continental',
    name: '欧州大陸',
    partnerName: '欧州育成提携',
    annualFee: 10000,
    merchPct: 3,
    youthPotBonus: 2,
    matchScoutRegions: ['europe', 'western_europe', 'northern_europe', 'domestic'],
    shortTag: '欧州POT +2 · 物販 +3%'
  },
  {
    id: 'east_asia',
    name: '東アジア',
    partnerName: 'アジア商業拠点',
    annualFee: 9000,
    merchPct: 5,
    youthPotBonus: 2,
    matchScoutRegions: ['asia', 'east_asia'],
    shortTag: '物販 +5% · 発掘 +2'
  },
  {
    id: 'africa',
    name: 'アフリカ',
    partnerName: '西アフリカ育成網',
    annualFee: 7000,
    merchPct: 2,
    youthPotBonus: 3,
    matchScoutRegions: ['africa'],
    shortTag: 'アフリカPOT +3 · 物販 +2%'
  },
  {
    id: 'north_america',
    name: '北米',
    partnerName: '北米ブランド拠点',
    annualFee: 8000,
    merchPct: 4,
    youthPotBonus: 1,
    matchScoutRegions: ['north_america', 'americas'],
    shortTag: '物販 +4% · 発掘 +1'
  }
];

// ==========================================================================
// Phase 4E: 選手名プール大幅拡充（主要6カ国 姓85+/名45+、小国 姓25+/名20+）
// ==========================================================================
(() => {
  if (typeof NATIONALITY_NAME_DATABASE === 'undefined' || !NATIONALITY_NAME_DATABASE) return;
  const extraNames = {
    England: {
      firstNames: ['Benjamin', 'Alexander', 'Finley', 'Sebastian', 'Isaac', 'Theo', 'Max', 'Harrison', 'Logan', 'Joseph', 'Toby', 'Jude', 'Reuben', 'Owen', 'Connor', 'Nathan', 'Harvey', 'Lewis', 'Declan', 'Kieran'],
      lastNames: ['Walker', 'Wright', 'Robinson', 'Thompson', 'White', 'Hall', 'Green', 'Wood', 'Clarke', 'Jackson', 'Harris', 'Martin', 'Lewis', 'King', 'Scott', 'Adams', 'Baker', 'Morris', 'Ward', 'Watson', 'Mitchell', 'Cook', 'Bell', 'Bailey', 'Richardson', 'Cox', 'Howard', 'Simpson', 'Ellis', 'Webb', 'Stevens', 'Murray', 'Ford', 'Hunt', 'Palmer', 'Holmes', 'Mills', 'Grant', 'Knight', 'Pearce', 'Barker', 'Walsh', 'Atkinson', 'Matthews', 'Bradley', 'harper', 'Lowe', 'Doyle', 'Fowler', 'Nolan', 'Sutton', 'Bates', 'Barton'].map(s => s[0].toUpperCase() + s.slice(1))
    },
    France: {
      firstNames: ['Mathieu', 'Baptiste', 'Guillaume', 'Quentin', 'Damien', 'Kevin', 'Sebastien', 'Benjamin', 'Nicolas', 'Mael', 'Sacha', 'Gabin', 'Milo', 'Nolan', 'Lilian', 'Yanis', 'Corentin', 'Kylian', 'Axel', 'Tristan'],
      lastNames: ['Martin', 'Bernard', 'Petit', 'Robert', 'Richard', 'Durand', 'Simon', 'Michel', 'Lefevre', 'David', 'Bertrand', 'Vincent', 'Morel', 'Andre', 'Mercier', 'Lambert', 'Bonnet', 'Dupont', 'Fontaine', 'Rousseau', 'Henry', 'Muller', 'Lemaire', 'Barbier', 'Arnaud', 'Aubert', 'Giraud', 'Leclerc', 'Lacroix', 'Bourgeois', 'Renaud', 'Lemoine', 'Perrot', 'Roche', 'Caron', 'Delacroix', 'Benoit', 'Meunier', 'Noel', 'Meyer', 'Blanchard', 'Prevost', 'Riviere', 'Lucas', 'Brun', 'Philippe', 'Boucher', 'Guillaume', 'Lecomte', 'Huet']
    },
    Spain: {
      firstNames: ['Andres', 'Enrique', 'Victor', 'Oscar', 'Sergio', 'Iker', 'Unai', 'Gorka', 'Aitor', 'Mikel', 'Pau', 'Marc', 'Pol', 'Oriol', 'Jordi', 'Arnau', 'Cristian', 'Samuel', 'Ismael', 'Cesar'],
      lastNames: ['Garcia', 'Martinez', 'Lopez', 'Sanchez', 'Perez', 'Gomez', 'Martin', 'Jimenez', 'Ruiz', 'Hernandez', 'Diaz', 'Moreno', 'Alvarez', 'Munoz', 'Romero', 'Alonso', 'Gutierrez', 'Rubio', 'Molina', 'Sanz', 'Iglesias', 'Nunez', 'Castillo', 'Santos', 'Guerrero', 'Lozano', 'Cano', 'Prieto', 'Mendez', 'Cruz', 'Calvo', 'Gallego', 'Vidal', 'Leon', 'Herrera', 'Marquez', 'Pena', 'Cabrera', 'Campos', 'Vega', 'Fuentes', 'Carrasco', 'Diez', 'Caballero', 'Nieto', 'Reyes', 'Pascual', 'Herrero', 'Gimenez', 'Vazquez', 'Suarez', 'Gil', 'Saez']
    },
    Germany: {
      firstNames: ['Marius', 'Dominik', 'Patrick', 'Kevin', 'Dennis', 'Sven', 'Christian', 'Stefan', 'Martin', 'Andreas', 'Matthias', 'Daniel', 'Michael', 'Markus', 'Lasse', 'Hannes', 'Jannis', 'Lennart', 'Bastian', 'Hendrik'],
      lastNames: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Schulz', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier', 'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König', 'Walter', 'Mayer', 'Huber', 'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Möller', 'Weiß', 'Jung', 'Hahn', 'Schubert', 'Vogel', 'Friedrich', 'Keller', 'Günther', 'Frank', 'Berger', 'Winkler', 'Roth', 'Beck', 'Lorenz', 'Baumann', 'Franke', 'Albrecht', 'Schuster', 'Simon', 'Ludwig', 'Böhm', 'Winter', 'Kraus', 'Martin', 'Schumacher', 'Krämer', 'Vogt', 'Stein', 'Jäger', 'Otto', 'Sommer', 'Groß', 'Seidel', 'Heinrich', 'Brandt', 'Haas', 'Schreiber', 'Graf', 'Dietrich', 'Ziegler', 'Kuhn']
    },
    Italy: {
      firstNames: ['Giacomo', 'Francesco', 'Antonio', 'Stefano', 'Roberto', 'fabio', 'claudio', 'paolo', 'emanuele', 'cristian', 'valerio', 'alberto', 'enrico', 'claudio', 'diego', 'mirko', 'lorenzo', 'simone', 'vincenzo', 'salvatore'].map(s => s[0].toUpperCase() + s.slice(1)),
      lastNames: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', 'D Angelo', 'Marchetti', 'Parisi', 'Villa', 'Conte', 'Ferraro', 'Ferri', 'Fabbri', 'Bianco', 'Marini', 'Grasso', 'Valentini', 'Messina', 'Sala', 'De Angelis', 'Gatti', 'Pellegrini', 'Palumbo', 'Sanna', 'Farina', 'Rizzi', 'Monti', 'Cattaneo', 'Morelli', 'Amato', 'Silvestri', 'Mazza', 'Testa', 'Grassi', 'Pellegrino', 'Carbone', 'Giuliani', 'Benedetti', 'Barone', 'Rossetti', 'Caputo', 'Montanari', 'Guerra', 'Palmieri', 'Bernardi', 'Martino', 'Fiore', 'De Rosa', 'Ferretti', 'Bellini', 'Basile', 'Riva']
    },
    Brazil: {
      firstNames: ['Kaio', 'Luan', 'Yuri', 'Caua', 'Kaua', 'Ruan', 'Joao', 'Miguel', 'Bernardo', 'Heitor', 'Enzo', 'Lorenzo', 'Theo', 'Breno', 'Cesar', 'Fabricio', 'Leandro', 'Marcelo', 'Danilo', 'Fernando'],
      lastNames: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa', 'Rocha', 'Dias', 'Nascimento', 'Andrade', 'Moreira', 'Nunes', 'Marques', 'Machado', 'Mendes', 'Freitas', 'Cardoso', 'Ramos', 'Goncalves', 'Santana', 'Teixeira', 'Moraes', 'Azevedo', 'Cavalcante', 'Campos', 'Tavares', 'Melo', 'Batista', 'Duarte', 'Pinto', 'Brito', 'Siqueira', 'Lacerda', 'Borges', 'Queiroz', 'Bezerra', 'Cunha', 'Aguiar', 'Nogueira', 'Peixoto', 'Figueiredo', 'Sales', 'Macedo', 'Farias', 'Magalhaes', 'Guimaraes', 'Pacheco', 'Coelho', 'Vargas', 'Barreto', 'Rezende', 'Fonseca', 'Antunes', 'Silveira', 'Prado', 'Medeiros', 'Moura', 'Viana', 'Pinheiro', 'Braga', 'Sampaio', 'Lemos', 'Amaral', 'Torres', 'Vidal', 'Caldas']
    },
    Netherlands: {
      firstNames: ['Noud', 'Owen', 'Gijs', 'Ties', 'Willem', 'Joris', 'Bas', 'Mark', 'Rik', 'Jeroen', 'Pieter', 'Wouter', 'Bart', 'Robin', 'Stefan'],
      lastNames: ['van Dijk', 'de Vries', 'van den Berg', 'van der Berg', 'Kok', 'Jacobs', 'de Haan', 'Vermeulen', 'van der Heijden', 'van der Veen', 'Kuipers', 'Veenstra', 'van der Laan', 'de Jong', 'Kuiper', 'Timmermans', 'Groen', 'Gerritsen', 'Jonker', 'van Dam', 'Smeets', 'ter Horst', 'de Bruin', 'van der Wal', 'Vink']
    },
    Portugal: {
      firstNames: ['Nuno', 'Rui', 'Hugo', 'Sergio', 'Vasco', 'Bernardo', 'Henrique', 'Filipe', 'Ricardo', 'Paulo', 'Jorge', 'David', 'Daniel', 'Simao', 'Dario'],
      lastNames: ['Mendes', 'Nogueira', 'Figueiredo', 'Azevedo', 'Fonseca', 'Machado', 'Melo', 'Brito', 'Tavares', 'Queiroz', 'Lemos', 'Amaral', 'Campos', 'Morais', 'Vaz', 'Barros', 'Correia', 'Guedes', 'Leite', 'Miranda', 'Moura', 'Nunes', 'Paiva', 'Pacheco', 'Valente']
    },
    Argentina: {
      firstNames: ['Federico', 'Esteban', 'Leandro', 'Cristian', 'Damián', 'Ezequiel', 'Hernan', 'Patricio', 'Sebastián', 'Alan', 'Kevin', 'Brian', 'Gaston', 'Mauro', 'Marcos'],
      lastNames: ['Gonzalez', 'Rodriguez', 'Gomez', 'Fernandez', 'Lopez', 'Diaz', 'Martinez', 'Perez', 'Garcia', 'Sanchez', 'Romero', 'Sosa', 'Torres', 'Alvarez', 'Ruiz', 'Ramirez', 'Flores', 'Benitez', 'Acosta', 'Medina', 'Herrera', 'Suarez', 'Aguirre', 'Gimenez', 'Gutierrez']
    },
    Belgium: {
      firstNames: ['Bram', 'Dries', 'Kobe', 'Seppe', 'Wout', 'Sander', 'Joren', 'Ward', 'Niels', 'Dieter', 'Stijn', 'Benoit', 'Thibaut', 'Loic', 'Florian'],
      lastNames: ['Janssen', 'De Vries', 'Vermeulen', 'Smets', 'De Backer', 'Van Damme', 'Hermans', 'Pauwels', 'Aerts', 'De Vos', 'Verhoeven', 'De Bruyn', 'Vandenberghe', 'Cools', 'Timmermans', 'Stevens', 'Smet', 'Van Acker', 'Bogaert', 'De Clercq', 'Lambrechts', 'Michiels', 'Segers', 'Van Hove', 'Desmet']
    },
    Croatia: {
      firstNames: ['Marko', 'Ivan', 'Luka', 'Filip', 'Josip', 'Antonio', 'Karlo', 'Petar', 'Matej', 'David', 'Bruno', 'Fran', 'Borna', 'Marin', 'Nikola'],
      lastNames: ['Horvat', 'Kovacevic', 'Babic', 'Maric', 'Juric', 'Novak', 'Kovacic', 'Knezevic', 'Vukovic', 'Markovic', 'Petrovic', 'Matic', 'Tomic', 'Pavlovic', 'Kovac', 'Bozic', 'Blazevic', 'Grgic', 'Peric', 'Filipovic', 'Vidovic', 'Radic', 'Saric', 'Lovric', 'Kralj']
    },
    Japan: {
      firstNames: ['Haruto', 'Yuto', 'Sota', 'Yuki', 'Hayato', 'Kaito', 'Ren', 'Riku', 'Takumi', 'Daiki', 'Shota', 'Kenta', 'Ryota', 'Kohei', 'Yuma'],
      lastNames: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Yamazaki', 'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Ishikawa']
    },
    Scotland: {
      firstNames: ['Callum', 'Fraser', 'Craig', 'Ross', 'Scott', 'Grant', 'Jamie', 'Kieran', 'Ewan', 'Aidan', 'Finlay', 'Rory', 'Brodie', 'Gavin', 'Duncan'],
      lastNames: ['MacLeod', 'Campbell', 'Stewart', 'Robertson', 'Thomson', 'Anderson', 'MacDonald', 'Reid', 'Murray', 'Clark', 'Ross', 'Walker', 'Paterson', 'Young']
    },
    Wales: {
      firstNames: ['Gareth', 'Rhys', 'Owain', 'Dylan', 'Iwan', 'Bryn', 'Ioan', 'Caleb', 'Ellis', 'Harri'],
      lastNames: ['Jones', 'Williams', 'Davies', 'Evans', 'Thomas', 'Roberts', 'Lewis', 'Hughes', 'Morgan', 'Griffiths', 'Edwards', 'Owen', 'James', 'Rees', 'Pritchard', 'Vaughan', 'Bowe', 'Pugh', 'Parry']
    },
    Ireland: {
      firstNames: ['Conor', 'Sean', 'Cian', 'Oisin', 'Darragh', 'Liam', 'Niall', 'Ronan', 'Shane', 'Eoin'],
      lastNames: ['Murphy', 'Kelly', 'O Sullivan', 'Walsh', 'Smith', 'O Brien', 'Byrne', 'Ryan', 'O Connor', 'O Neill', 'Reilly', 'Doyle', 'McCarthy', 'Gallagher']
    },
    Austria: {
      firstNames: ['Lukas', 'Tobias', 'Maximilian', 'Jakob', 'David', 'Felix', 'Jonas', 'Paul', 'Florian', 'Stefan', 'Philipp', 'Christoph', 'Sebastian', 'Matthias', 'Dominik', 'Simon'],
      lastNames: ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Müller', 'Pichler', 'Steiner', 'Moser', 'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder']
    },
    Switzerland: {
      firstNames: ['Noah', 'Liam', 'Matteo', 'Leon', 'Luca', 'Elias', 'Julian', 'Nico', 'Fabian', 'Sandro'],
      lastNames: ['Müller', 'Meier', 'Schmid', 'Keller', 'Weber', 'Huber', 'Schneider', 'Meyer', 'Steiner', 'Fischer', 'Gerber', 'Brunner', 'Baumann', 'Frei']
    },
    Denmark: {
      firstNames: ['William', 'Noah', 'Oscar', 'Lucas', 'Carl', 'Oliver', 'Emil', 'Alfred', 'Malthe', 'Valdemar'],
      lastNames: ['Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Sorensen', 'Rasmussen', 'Jorgensen', 'Petersen', 'Madsen', 'Kristensen', 'Olsen']
    },
    Norway: {
      firstNames: ['Jakob', 'Emil', 'Noah', 'Oliver', 'Filip', 'William', 'Lucas', 'Liam', 'Henrik', 'Oskar'],
      lastNames: ['Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen', 'Jensen', 'Karlsen', 'Johnsen', 'Pettersen', 'Eriksen', 'Berg']
    },
    Sweden: {
      firstNames: ['William', 'Liam', 'Noah', 'Hugo', 'Oliver', 'Lucas', 'Nils', 'Matteo', 'Valter', 'August'],
      lastNames: ['Andersson', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson', 'Svensson', 'Gustafsson', 'Pettersson', 'Jonsson', 'Jansson', 'Hansson']
    },
    Turkey: {
      firstNames: ['Yusuf', 'Eymen', 'Omer', 'Mirac', 'Kerem', 'Mustafa', 'Emir', 'Aras', 'Ali', 'Cinar'],
      lastNames: ['Yilmaz', 'Kaya', 'Demir', 'Celik', 'Sahin', 'Yildiz', 'Yildirim', 'Ozturk', 'Aydin', 'Ozdemir', 'Arslan', 'Dogan', 'Kilic', 'Aslan']
    },
    Greece: {
      firstNames: ['Georgios', 'Konstantinos', 'Dimitrios', 'Ioannis', 'Nikolaos', 'Panagiotis', 'Vasileios', 'Christos', 'Athanasios', 'Michail'],
      lastNames: ['Papadopoulos', 'Pappas', 'Nikolaou', 'Georgiou', 'Vlahos', 'Angelopoulos', 'Karagiannis', 'Dimitriou', 'Oikonomou', 'Papageorgiou', 'Makris', 'Petrou', 'Alexiou', 'Katsaros']
    },
    Ukraine: {
      firstNames: ['Oleksandr', 'Artem', 'Maksym', 'Bohdan', 'Dmytro', 'Vladyslav', 'Nazar', 'Taras', 'Mykola', 'Yevhen'],
      lastNames: ['Melnyk', 'Shevchenko', 'Boyko', 'Kovalenko', 'Bondarenko', 'Tkachenko', 'Kovalchuk', 'Kravchenko', 'Oliynyk', 'Shevchuk', 'Polishchuk', 'Savchenko', 'Rudenko', 'Moroz']
    },
    Poland: {
      firstNames: ['Antoni', 'Jan', 'Aleksander', 'Franciszek', 'Nikodem', 'Jakub', 'Leon', 'Stanislaw', 'Mikolaj', 'Szymon'],
      lastNames: ['Nowak', 'Kowalski', 'Wisniewski', 'Wojcik', 'Kowalczyk', 'Kaminski', 'Lewandowski', 'Zielinski', 'Szymanski', 'Wozniak', 'Dabrowski', 'Kozlowski', 'Jankowski', 'Mazur']
    },
    Czechia: {
      firstNames: ['Jakub', 'Jan', 'Tomas', 'Matyas', 'Adam', 'Filip', 'Vojtech', 'Lukas', 'Martin', 'Matej', 'Ondrej', 'Marek', 'Petr'],
      lastNames: ['Novak', 'Svoboda', 'Novotny', 'Dvorak', 'Cerny', 'Prochazka', 'Kucera', 'Vesely', 'Horak', 'Nemec', 'Pokorny', 'Marek', 'Pospisil', 'Hajek']
    },
    Serbia: {
      firstNames: ['Luka', 'Lazar', 'Vuk', 'Stefan', 'Aleksa', 'Filip', 'Nikola', 'Marko', 'Milos', 'Uros'],
      lastNames: ['Jovanovic', 'Petrovic', 'Nikolic', 'Markovic', 'Djordjevic', 'Stojanovic', 'Ilic', 'Stankovic', 'Pavlovic', 'Milosevic', 'Popovic', 'Radovic', 'Kostic', 'Todorovic']
    },
    Hungary: {
      firstNames: ['Bence', 'Mate', 'Dominik', 'Levente', 'Noel', 'Daniel', 'Marcell', 'Adam', 'Olivér', 'Balazs'],
      lastNames: ['Nagy', 'Kovacs', 'Toth', 'Szabo', 'Horvath', 'Varga', 'Kiss', 'Molnar', 'Nemeth', 'Farkas', 'Balogh', 'Papp', 'Takacs', 'Juhasz']
    },
    Romania: {
      firstNames: ['Andrei', 'Alexandru', 'Stefan', 'David', 'Matei', 'Gabriel', 'Ionut', 'Cristian', 'Mihai', 'Vlad'],
      lastNames: ['Popa', 'Popescu', 'Radu', 'Dumitru', 'Stan', 'Stoica', 'Gheorghe', 'Matei', 'Ciobanu', 'Ionescu', 'Rusu', 'Marin', 'Tudor', 'Dobre']
    },
    Bulgaria: {
      firstNames: ['Aleksandar', 'Georgi', 'Martin', 'Kaloyan', 'Boris', 'Dimitar', 'Teodor', 'Daniel', 'Nikola', 'Viktor', 'Ivaylo', 'Petar'],
      lastNames: ['Ivanov', 'Georgiev', 'Dimitrov', 'Petrov', 'Nikolov', 'Hristov', 'Stoyanov', 'Todorov', 'Iliev', 'Angelov', 'Vasilev', 'Atanasov', 'Kolev', 'Marin']
    },
    Slovakia: {
      firstNames: ['Jakub', 'Samuel', 'Adam', 'Michal', 'Oliver', 'Filip', 'Tomas', 'Martin', 'Lukas', 'Matej'],
      lastNames: ['Horvath', 'Kovac', 'Varga', 'Toth', 'Nagy', 'Balaz', 'Szabo', 'Molnar', 'Balog', 'Lukac', 'Novak', 'Kral', 'Bielik', 'Polak']
    },
    Slovenia: {
      firstNames: ['Luka', 'Filip', 'Nik', 'Jakob', 'Mark', 'Liam', 'Lan', 'Oskar', 'Tim', 'Lovro'],
      lastNames: ['Novak', 'Horvat', 'Kovac', 'Krajnc', 'Zupancic', 'Potocnik', 'Kovacic', 'Mlakar', 'Kos', 'Vidmar', 'Golob', 'Turk', 'Bozic', 'Kralj']
    },
    Cyprus: {
      firstNames: ['Andreas', 'Giorgos', 'Michalis', 'Nikos', 'Costas', 'Christos', 'Panagiotis', 'Marios', 'Stavros', 'Kyriakos', 'Antonis', 'Sotiris'],
      lastNames: ['Georgiou', 'Charalambous', 'Ioannou', 'Nicolaou', 'Christodoulou', 'Constantinou', 'Michael', 'Savva', 'Demetriou', 'Andreou', 'Kyriacou', 'Stylianou', 'Antoniou', 'Panayi', 'Hadjis']
    },
    Azerbaijan: {
      firstNames: ['Ali', 'Huseyn', 'Yusif', 'Umid', 'Murad', 'Omar', 'Mahammad', 'Tunar', 'Rashad', 'Farid', 'Elvin', 'Kamran'],
      lastNames: ['Mammadov', 'Aliyev', 'Hasanov', 'Huseynov', 'Quliyev', 'Rahimov', 'Karimov', 'Ibrahimov', 'Ahmadov', 'Jafarov', 'Mustafayev', 'Suleymanov', 'Babayev', 'Taghiyev', 'Rzayev']
    },
    Israel: {
      firstNames: ['Noam', 'David', 'Uri', 'Ariel', 'Eitan', 'Daniel', 'Itai', 'Yonatan', 'Omer', 'Amit', 'Ido', 'Lavi'],
      lastNames: ['Cohen', 'Levi', 'Mizrahi', 'Peretz', 'Biton', 'Dahan', 'Avraham', 'Friedman', 'Malka', 'Azulay', 'Katz', 'Yosef', 'Amar', 'Ohayon', 'Hadad']
    },
    Iceland: {
      firstNames: ['Aron', 'Alexander', 'Emil', 'Kari', 'Viktor', 'Jon', 'Sigurdur', 'Gunnar', 'Olafur', 'Einar', 'Kristjan', 'Bjorn'],
      lastNames: ['Jonsson', 'Sigurdsson', 'Gudmundsson', 'Einarsson', 'Gunnarsson', 'Olafsson', 'Magnusson', 'Kristjansson', 'Bjornsson', 'Stefansson', 'Johannsson', 'Halldorsson', 'Palson', 'Ragnarsson', 'Thorsson']
    },
    Finland: {
      firstNames: ['Leo', 'Eino', 'Oliver', 'Elias', 'Onni', 'Vaino', 'Toivo', 'Oiva', 'Joel', 'Mikael', 'Aleksi', 'Lauri'],
      lastNames: ['Korhonen', 'Virtanen', 'Makinen', 'Nieminen', 'Makela', 'Hamalainen', 'Laine', 'Heikkinen', 'Koskinen', 'Jarvinen', 'Lehtonen', 'Lehtinen', 'Saarinen', 'Salminen', 'Heinonen']
    },
    Uruguay: {
      firstNames: ['Mateo', 'Bautista', 'Santiago', 'Felipe', 'Joaquin', 'Thiago', 'Lucas', 'Agustin', 'Ignacio', 'Martin'],
      lastNames: ['Rodriguez', 'Gonzalez', 'Martinez', 'Fernandez', 'Perez', 'Garcia', 'Silva', 'Lopez', 'Pereira', 'Sosa', 'Diaz', 'Alvarez', 'Suarez', 'Mendez']
    },
    Colombia: {
      firstNames: ['Santiago', 'Mateo', 'Samuel', 'Sebastian', 'Matias', 'Alejandro', 'Emiliano', 'Diego', 'Daniel', 'Nicolas'],
      lastNames: ['Rodriguez', 'Martinez', 'Garcia', 'Gomez', 'Lopez', 'Gonzalez', 'Hernandez', 'Sanchez', 'Ramirez', 'Perez', 'Diaz', 'Torres', 'Rojas', 'Vargas']
    },
    Ecuador: {
      firstNames: ['Mateo', 'Thiago', 'Liam', 'Dylan', 'Matias', 'Sebastian', 'Lucas', 'Samuel', 'Emiliano', 'Gael', 'Angel', 'Isaac'],
      lastNames: ['Zambrano', 'Sanchez', 'Rodriguez', 'Garcia', 'Lopez', 'Mendoza', 'Cedeño', 'Vera', 'Chavez', 'Torres', 'Morales', 'Castro', 'Ortega', 'Salazar', 'Paredes']
    },
    Chile: {
      firstNames: ['Mateo', 'Gaspar', 'Lucas', 'Santiago', 'Benjamin', 'Vicente', 'Agustin', 'Tomas', 'Maximo', 'Alonso', 'Joaquin', 'Martin'],
      lastNames: ['Gonzalez', 'Munoz', 'Rojas', 'Diaz', 'Perez', 'Soto', 'Contreras', 'Silva', 'Martinez', 'Sepulveda', 'Morales', 'Rodriguez', 'Lopez', 'Fuentes', 'Hernandez']
    },
    Nigeria: {
      firstNames: ['Chinedu', 'Emeka', 'Tunde', 'Sadiq', 'Ibrahim', 'Samuel', 'Victor', 'Emmanuel', 'Daniel', 'Joseph'],
      lastNames: ['Okafor', 'Balogun', 'Adebayo', 'Ogunleye', 'Eze', 'Chukwu', 'Ibrahim', 'Musa', 'Abubakar', 'Olawale', 'Nwosu', 'Okonkwo', 'Suleiman', 'Bello']
    },
    Senegal: {
      firstNames: ['Mamadou', 'Ibrahima', 'Cheikh', 'Ousmane', 'Moussa', 'Abdoulaye', 'Pape', 'Saliou', 'Modou', 'Lamine'],
      lastNames: ['Ndiaye', 'Diop', 'Fall', 'Diallo', 'Ba', 'Sy', 'Sarr', 'Gueye', 'Faye', 'Mbaye', 'Cisse', 'Seck', 'Thiam', 'Diouf', 'Kouyate', 'Mendie', 'Samb', 'Niang']
    },
    Morocco: {
      firstNames: ['Youssef', 'Mohamed', 'Amine', 'Adam', 'Rayan', 'Mehdi', 'Omar', 'Hamza', 'Ayoub', 'Anas'],
      lastNames: ['Alaoui', 'Bennani', 'El Idrissi', 'Berrada', 'Tazi', 'Fassi', 'Benali', 'Chraibi', 'Kettani', 'Lahlou', 'Mansouri', 'El Amrani', 'Ziani', 'Haddad']
    },
    IvoryCoast: {
      firstNames: ['Kouassi', 'Yao', 'Koffi', 'Serge', 'Franck', 'Wilfried', 'Max', 'Eric', 'Jean', 'Ibrahim'],
      lastNames: ['Kone', 'Coulibaly', 'Traore', 'Diallo', 'Bamba', 'Toure', 'Yao', 'Kouassi', 'Koffi', 'N Guessan', 'Ouattara', 'Diabate', 'Fofana', 'Sangare']
    },
    Ghana: {
      firstNames: ['Kwame', 'Kofi', 'Yaw', 'Kojo', 'Emmanuel', 'Samuel', 'Daniel', 'Joseph', 'Michael', 'Isaac'],
      lastNames: ['Mensah', 'Osei', 'Boateng', 'Appiah', 'Owusu', 'Asante', 'Agyemang', 'Amoah', 'Frimpong', 'Adjei', 'Opoku', 'Darko', 'Boadu', 'Antwi']
    },
    Egypt: {
      firstNames: ['Mohamed', 'Ahmed', 'Mahmoud', 'Omar', 'Youssef', 'Karim', 'Tarek', 'Mostafa', 'Hassan', 'Ali', 'Khaled', 'Amr'],
      lastNames: ['Mohamed', 'Ahmed', 'Mahmoud', 'Hassan', 'Ibrahim', 'Ali', 'Sayed', 'Hussein', 'El-Sayed', 'Mostafa', 'Abdelrahman', 'Mansour', 'Nasser', 'Soliman', 'Fathy', 'Zaki', 'Gaber', 'El-Shenawy', 'Ashour']
    },
    Cameroon: {
      firstNames: ['Samuel', 'Jean', 'Paul', 'Eric', 'Christian', 'Patrick', 'Michel', 'Franck', 'Andre', 'Olivier', 'Brice', 'Joel'],
      lastNames: ['Nkomo', 'Mbarga', 'Atangana', 'Etoa', 'Fouda', 'Mvondo', 'Ndongo', 'Onana', 'Abanda', 'Biloa', 'Essomba', 'Mballa', 'Ndi', 'Tchatchoua', 'Kameni']
    },
    SouthKorea: {
      firstNames: ['Minjun', 'Seojun', 'Doyun', 'Yejun', 'Siwoo', 'Hajun', 'Jiho', 'Juwon', 'Gunwoo', 'Hyunwoo', 'Jimin', 'Seunghyun'],
      lastNames: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Oh', 'Seo', 'Shin', 'Kwon', 'Hwang', 'Ahn', 'Song', 'Ryu', 'Hong']
    },
    Australia: {
      firstNames: ['Oliver', 'Noah', 'Jack', 'William', 'Leo', 'Lucas', 'Thomas', 'Henry', 'Charlie', 'James', 'Liam', 'Ethan'],
      lastNames: ['Smith', 'Jones', 'Williams', 'Brown', 'Wilson', 'Taylor', 'Johnson', 'White', 'Martin', 'Anderson', 'Thompson', 'Nguyen', 'Thomas', 'Walker', 'Harris']
    },
    USA: {
      firstNames: ['Liam', 'Noah', 'Oliver', 'Elijah', 'James', 'William', 'Benjamin', 'Lucas', 'Henry', 'Theodore'],
      lastNames: ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson']
    },
    Mexico: {
      firstNames: ['Santiago', 'Mateo', 'Sebastian', 'Leonardo', 'Matias', 'Emiliano', 'Diego', 'Daniel', 'Miguel', 'Alexander', 'Alejandro', 'Gael'],
      lastNames: ['Hernandez', 'Garcia', 'Martinez', 'Lopez', 'Gonzalez', 'Perez', 'Rodriguez', 'Sanchez', 'Ramirez', 'Cruz', 'Flores', 'Gomez', 'Morales', 'Vazquez', 'Reyes']
    },
    Canada: {
      firstNames: ['Noah', 'Liam', 'Jackson', 'Lucas', 'Oliver', 'Benjamin', 'Leo', 'William', 'Theodore', 'Ethan', 'Owen', 'Nathan'],
      lastNames: ['Smith', 'Brown', 'Tremblay', 'Martin', 'Roy', 'Gagnon', 'Lee', 'Wilson', 'Johnson', 'MacDonald', 'Taylor', 'Campbell', 'Anderson', 'Jones', 'Leblanc']
    }
  };
  Object.keys(extraNames).forEach(nat => {
    const base = NATIONALITY_NAME_DATABASE[nat];
    const ex = extraNames[nat];
    if (!base || !ex) return;
    base.firstNames = [...new Set([...base.firstNames, ...(ex.firstNames || [])])];
    base.lastNames = [...new Set([...base.lastNames, ...(ex.lastNames || [])])];
  });
})();
