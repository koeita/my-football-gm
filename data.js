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
  { rank: 'S', focus: 'motivation', nationality: 'Germany', age: 57, preferredFormation: '4-3-3', preferredTactic: 'gegenpress', weeklyWage: 130, bio: '電光石火のハイプレスと情熱的なメンタリティで圧倒する闘将。' },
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
  { rank: 'A', focus: 'tactics', nationality: 'France', age: 49, preferredFormation: '4-2-3-1', preferredTactic: 'wingplay', weeklyWage: 86, bio: '両翼の爆発的スピードを最大限に引き出すサイドアタックの達人。' },
  { rank: 'A', focus: 'discipline', nationality: 'Croatia', age: 53, preferredFormation: '4-3-1-2', preferredTactic: 'counter', weeklyWage: 82, bio: '中盤の密度と勝負強いリアクションサッカーを極めた知将。' },
  { rank: 'A', focus: 'motivation', nationality: 'Argentina', age: 47, preferredFormation: '3-4-3', preferredTactic: 'wingplay', weeklyWage: 85, bio: '情熱的なワイドアタックと選手との強い信頼関係でチームを牽引する。' },
  { rank: 'A', focus: 'development', nationality: 'Spain', age: 44, preferredFormation: '4-1-2-3', preferredTactic: 'possession', weeklyWage: 80, bio: '技術と戦術知性を重視し、下部組織出身者を主力へと育て上げる。' },

  // --- Bランク（18名：実力派） ---
  { rank: 'B', focus: 'motivation', nationality: 'England', age: 47, preferredFormation: '4-3-3', preferredTactic: 'gegenpress', weeklyWage: 72, bio: '運動量とアグレッシブなプレッシングでチームの一体感を高める。' },
  { rank: 'B', focus: 'tactics', nationality: 'Italy', age: 45, preferredFormation: '4-2-3-1', preferredTactic: 'possession', weeklyWage: 74, bio: '自陣深くで誘い出し一気にスペースを攻略するパスサッカーの信奉者。' },
  { rank: 'B', focus: 'discipline', nationality: 'Germany', age: 50, preferredFormation: '3-4-3', preferredTactic: 'gegenpress', weeklyWage: 70, bio: '統率された3バックと鋭利なショートカウンターを得意とする実力者。' },
  { rank: 'B', focus: 'tactics', nationality: 'Portugal', age: 47, preferredFormation: '4-2-3-1', preferredTactic: 'wingplay', weeklyWage: 65, bio: 'サイドアタックと中盤のバランスに優れた堅実な手腕。' },
  { rank: 'B', focus: 'development', nationality: 'England', age: 52, preferredFormation: '4-3-3', preferredTactic: 'possession', weeklyWage: 62, bio: 'ボール保持と洗練されたパスワークで主導権を握る正統派。' },
  { rank: 'B', focus: 'discipline', nationality: 'Portugal', age: 50, preferredFormation: '5-3-2', preferredTactic: 'counter', weeklyWage: 62, bio: '強固な守備ブロックと一撃必殺のカウンターに特化した守備の職人。' },
  { rank: 'B', focus: 'motivation', nationality: 'England', age: 53, preferredFormation: '4-4-2', preferredTactic: 'counter', weeklyWage: 58, bio: '肉弾戦と魂のディフェンス、直接的なロングボールで耐え抜く武闘派。' },
  { rank: 'B', focus: 'tactics', nationality: 'Denmark', age: 46, preferredFormation: '3-5-2', preferredTactic: 'wingplay', weeklyWage: 64, bio: 'ウイングバックの上下動を軸にデータ分析を駆使するモダン指揮官。' },
  { rank: 'B', focus: 'discipline', nationality: 'Italy', age: 52, preferredFormation: '5-3-2', preferredTactic: 'parkthebus', weeklyWage: 66, bio: 'ペナルティエリアを完全に封鎖する鉄壁の守備戦術を徹底する。' },
  { rank: 'B', focus: 'development', nationality: 'Belgium', age: 43, preferredFormation: '4-2-3-1', preferredTactic: 'possession', weeklyWage: 60, bio: '若手アタッカーの才能を開花させる柔軟な攻撃戦術が持ち味。' },
  { rank: 'B', focus: 'tactics', nationality: 'Netherlands', age: 51, preferredFormation: '4-3-3', preferredTactic: 'wingplay', weeklyWage: 68, bio: '伝統的なウイングプレーとハイプレスを融合させた攻撃的スタイル。' },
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
  { rank: 'C', focus: 'tactics', nationality: 'Denmark', age: 42, preferredFormation: '4-4-2', preferredTactic: 'wingplay', weeklyWage: 35, bio: 'シンプルなサイドアタックとクロス攻撃で手堅く戦う実務派。' }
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
  northlondon_a: 'ASA',
  london_fc: 'CHB',
  northlondon_w: 'TTW',
  newcastle_u: 'NCK',
  aston_v: 'AVV',
  brighton_g: 'BHG',
  southlondon_p: 'CPP',
  westlondon_c: 'FLW',
  westlondon_b: 'BFB',
  merseyside_b: 'EVB',
  southcoast_c: 'BMC',
  nottingham_r: 'NFR',
  ipswich_t: 'IPB',
  leeds_u: 'LDW',
  sunderland_a: 'SLR',
  coventry_c: 'CVS',
  hull_c: 'HLY',
  // 旧1部クラブ互換用
  eastlondon_h: 'WHW',
  midlands_w: 'WLG',
  leicester_f: 'LCB',
  southampton_s: 'SHR'
};

function getClubShortCode(clubOrId) {
  if (!clubOrId) return 'LFC';
  const id = typeof clubOrId === 'string' ? clubOrId : (clubOrId && clubOrId.id);
  if (id && CLUB_SHORT_CODES[id]) return CLUB_SHORT_CODES[id];
  if (typeof clubOrId === 'object' && clubOrId && clubOrId.shortName) return clubOrId.shortName;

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
  'northlondon_a': { shape: 'crest',        primaryColor: '#ef0107', secondaryColor: '#ffffff', accentColor: '#db9b32', pattern: 'sleeve-split',      motif: 'cannon',       code: 'ASA', symbol: 'ASA' },
  'london_fc':     { shape: 'circle',       primaryColor: '#034694', secondaryColor: '#ffffff', accentColor: '#dba111', pattern: 'ring',              motif: 'lion-stars',   code: 'CHB', symbol: 'CHB' },
  'northlondon_w': { shape: 'hexagon',      primaryColor: '#f4f6f9', secondaryColor: '#132257', accentColor: '#9fb0c7', pattern: 'solid',             motif: 'spurs-tower',  code: 'TTW', symbol: 'TTW' },
  'newcastle_u':   { shape: 'shield',       primaryColor: '#1a1d20', secondaryColor: '#ffffff', accentColor: '#d4af37', pattern: 'stripes-vertical',  motif: 'castle',       code: 'NCK', symbol: 'NCK' },
  'aston_v':       { shape: 'crest',        primaryColor: '#670e36', secondaryColor: '#95bfe5', accentColor: '#fee505', pattern: 'halves-horizontal', motif: 'crown-star',   code: 'AVV', symbol: 'AVV' },
  'brighton_g':    { shape: 'circle',       primaryColor: '#0057b8', secondaryColor: '#ffffff', accentColor: '#ffcc00', pattern: 'stripes-vertical',  motif: 'seagull',      code: 'BHG', symbol: 'BHG' },
  'southlondon_p': { shape: 'crest',        primaryColor: '#1b458f', secondaryColor: '#c4122e', accentColor: '#ffffff', pattern: 'stripes-vertical',  motif: 'eagle',        code: 'CPP', symbol: 'CPP' },
  'westlondon_c':  { shape: 'shield',       primaryColor: '#ffffff', secondaryColor: '#181b20', accentColor: '#cc0000', pattern: 'split-vertical',    motif: 'cross-swords', code: 'FLW', symbol: 'FLW' },
  'westlondon_b':  { shape: 'circle',       primaryColor: '#e30613', secondaryColor: '#ffffff', accentColor: '#181b20', pattern: 'quarters',          motif: 'honeycomb',    code: 'BFB', symbol: 'BFB' },
  'merseyside_b':  { shape: 'crest-tall',   primaryColor: '#003399', secondaryColor: '#ffffff', accentColor: '#f5c542', pattern: 'sash-diagonal',     motif: 'tower-laurel', code: 'EVB', symbol: 'EVB' },
  'southcoast_c':  { shape: 'shield',       primaryColor: '#da291c', secondaryColor: '#14171a', accentColor: '#f5c542', pattern: 'stripes-vertical',  motif: 'wave-star',    code: 'BMC', symbol: 'BMC' },
  'nottingham_r':  { shape: 'circle',       primaryColor: '#dd0000', secondaryColor: '#ffffff', accentColor: '#f5c542', pattern: 'solid',             motif: 'tree-stars',   code: 'NFR', symbol: 'NFR' },
  'ipswich_t':     { shape: 'shield',       primaryColor: '#004494', secondaryColor: '#ffffff', accentColor: '#de2c37', pattern: 'stripes-vertical',  motif: 'castle',       code: 'IPB', symbol: 'IPB' },
  'leeds_u':       { shape: 'crest',        primaryColor: '#ffffff', secondaryColor: '#1d428a', accentColor: '#ffcd00', pattern: 'split-vertical',    motif: 'crown-star',   code: 'LDW', symbol: 'LDW' },
  'sunderland_a':  { shape: 'shield',       primaryColor: '#eb172b', secondaryColor: '#ffffff', accentColor: '#d4af37', pattern: 'stripes-vertical',  motif: 'ship',         code: 'SLR', symbol: 'SLR' },
  'coventry_c':    { shape: 'circle',       primaryColor: '#00a3e0', secondaryColor: '#1d252c', accentColor: '#ffffff', pattern: 'halves-horizontal', motif: 'laurel',       code: 'CVS', symbol: 'CVS' },
  'hull_c':        { shape: 'shield',       primaryColor: '#f7941d', secondaryColor: '#111111', accentColor: '#ffffff', pattern: 'stripes-vertical',  motif: 'star-1',       code: 'HLY', symbol: 'HLY' },
  // 旧1部クラブ互換用
  'eastlondon_h':  { shape: 'shield',       primaryColor: '#7a263a', secondaryColor: '#1bb1e7', accentColor: '#f3d459', pattern: 'chevron',           motif: 'hammers',      code: 'WHW', symbol: 'WHW' },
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
  }

  if (clubId && CLUB_KIT_MAP[clubId]) {
    return CLUB_KIT_MAP[clubId];
  }
  if (clubObj && clubObj.kit && clubObj.kit.home && clubObj.kit.away) {
    return clubObj.kit;
  }

  // 名前やIDから既知のクラブを検索
  if (!clubObj || !clubObj.primaryColor) {
    const allBigFive = typeof getAllBigFiveClubs === 'function' ? getAllBigFiveClubs() : [];
    const matched = (typeof CLUB_DEFINITIONS !== 'undefined' && CLUB_DEFINITIONS.find(c => c.id === clubId || c.name === clubName))
      || allBigFive.find(c => c.id === clubId || c.name === clubName);
    if (matched) {
      if (matched.id && CLUB_KIT_MAP[matched.id]) return CLUB_KIT_MAP[matched.id];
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

  return {
    home: { primary: pColor, secondary: sColor },
    away: { primary: awayPrimary, secondary: awaySecondary }
  };
}

function resolveMatchKits(homeClub, awayClub) {
  const hKitSpec = resolveClubKit(homeClub);
  const aKitSpec = resolveClubKit(awayClub);

  const homeActive = {
    primary: hKitSpec.home.primary,
    secondary: hKitSpec.home.secondary,
    text: getContrastTextColor(hKitSpec.home.primary)
  };

  let awayCand = aKitSpec.home;
  if (getColorDistance(homeActive.primary, awayCand.primary) < 125) {
    awayCand = aKitSpec.away;
  }
  if (getColorDistance(homeActive.primary, awayCand.primary) < 120) {
    const hLum = getColorLuminance(homeActive.primary);
    awayCand = hLum >= 140
      ? { primary: '#111827', secondary: '#f5c542' }
      : { primary: '#f8fafc', secondary: '#1e293b' };
  }

  const awayActive = {
    primary: awayCand.primary,
    secondary: awayCand.secondary,
    text: getContrastTextColor(awayCand.primary)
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
      if (avoidHexList.every(hex => getColorDistance(cand.primary, hex) >= 100)) {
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
    homeGk,
    awayGk
  };
}

if (typeof window !== 'undefined') {
  window.CLUB_KIT_MAP = CLUB_KIT_MAP;
  window.getColorDistance = getColorDistance;
  window.getContrastTextColor = getContrastTextColor;
  window.resolveClubKit = resolveClubKit;
  window.resolveMatchKits = resolveMatchKits;
}

let emblemSvgUidCounter = 0;

/**
 * 7種のクレスト形状（外枠・クリップパス・内枠ディテール）を構築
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
 * 9種の伝統フィールド模様を構築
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
    case 'circle-center':
      return `
        <circle cx="50" cy="50" r="24" fill="${secondaryColor}" opacity="0.24"/>
        <circle cx="50" cy="50" r="33" fill="none" stroke="${secondaryColor}" stroke-width="2" opacity="0.5"/>
      `;
    default:
      // solid: ピンストライプ＋同心装飾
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
    default:
      return `${starPath(50, 26, 5.2)}${starPath(50, 75, 4.6)}`;
  }
}

/**
 * クラブオブジェクト・ID・名称から統一エンブレム設定（3文字コード・形状・配色・模様・モチーフ）を解決する
 */
function resolveClubEmblemConfig(clubOrNameOrId) {
  let clubId = '';
  let clubName = '';
  let clubObj = null;
  let emblemConf = null;

  if (typeof clubOrNameOrId === 'object') {
    clubObj = clubOrNameOrId;
    clubId = clubOrNameOrId.id || '';
    clubName = clubOrNameOrId.name || '';
    emblemConf = clubOrNameOrId.emblem || (clubId ? CLUB_EMBLEM_MAP[clubId] : null);
  } else if (typeof clubOrNameOrId === 'string') {
    if (CLUB_EMBLEM_MAP[clubOrNameOrId]) {
      clubId = clubOrNameOrId;
      emblemConf = CLUB_EMBLEM_MAP[clubOrNameOrId];
    } else {
      clubName = clubOrNameOrId;
      const allBigFive = typeof getAllBigFiveClubs === 'function' ? getAllBigFiveClubs() : [];
      const matchedClub = (typeof gameState !== 'undefined' && Array.isArray(gameState.clubs) && gameState.clubs.find(c => c.name === clubName || c.id === clubName || clubName.includes(c.name)))
        || (typeof CLUB_DEFINITIONS !== 'undefined' && CLUB_DEFINITIONS.find(c => c.name === clubName || c.id === clubName || clubName.includes(c.name)))
        || allBigFive.find(c => c.name === clubName || c.id === clubName);
      if (matchedClub) {
        clubObj = matchedClub;
        clubId = matchedClub.id || '';
        clubName = matchedClub.name || clubName;
        emblemConf = matchedClub.emblem || (clubId ? CLUB_EMBLEM_MAP[clubId] : null);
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
      code: emblemConf.code || code
    };
  }

  // competitions.js 等で定義されたクラブ（primaryColor / pattern / shortName あり）
  const src = clubObj;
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
    code
  };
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

  const { shape, primaryColor, secondaryColor, accentColor, pattern, motif, code } = resolveClubEmblemConfig(clubOrNameOrId);
  const uid = 'emb-' + (++emblemSvgUidCounter);
  const shapeSpec = buildEmblemShapeSpec(shape, accentColor);
  const patternElements = buildEmblemPatternSvg(pattern, primaryColor, secondaryColor, accentColor);
  const motifElements = buildEmblemMotifSvg(motif, accentColor, secondaryColor);
  const bannerBorderColor = accentColor || secondaryColor || '#ffffff';

  // 中央横断バナー帯：背景模様と文字が干渉せず、18pxでも3文字コードがくっきり読める
  const bannerSvg = shape === 'circle'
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
      <text x="50" y="51" font-family="'Barlow Condensed', 'Roboto Mono', 'Arial Black', sans-serif" font-weight="800" font-size="24" letter-spacing="1.2" text-anchor="middle" dominant-baseline="central" fill="#ffffff">${code}</text>
    </svg>
  `.trim();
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
    name: 'アーセナル A',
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
    name: 'チェルシー B',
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
    name: 'トッテナム W',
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
    name: 'アストンヴィラ V',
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
    name: 'クリスタルパレス P',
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
    name: 'フラム W',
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
    name: 'ブレントフォード B',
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
    name: 'エヴァートン B',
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
    emblem: CLUB_EMBLEM_MAP['madrid'], kit: CLUB_KIT_MAP['madrid'], name: 'レアルマドリード W', country: 'スペイン', basePower: 75, budget: 120000 },
  { id: 'barcelona',
    emblem: CLUB_EMBLEM_MAP['barcelona'], kit: CLUB_KIT_MAP['barcelona'], name: 'バルセロナ G', country: 'スペイン', basePower: 73, budget: 95000 },
  { id: 'munich',
    emblem: CLUB_EMBLEM_MAP['munich'], kit: CLUB_KIT_MAP['munich'], name: 'バイエルン R', country: 'ドイツ', basePower: 74, budget: 105000 },
  { id: 'milano',
    emblem: CLUB_EMBLEM_MAP['milano'], kit: CLUB_KIT_MAP['milano'], name: 'ミラン R', country: 'イタリア', basePower: 71, budget: 82000 },
  { id: 'torino',
    emblem: CLUB_EMBLEM_MAP['torino'], kit: CLUB_KIT_MAP['torino'], name: 'ユヴェントス W', country: 'イタリア', basePower: 71, budget: 85000 },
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

// 1チームの初期27名構成（スタメン11名＋控え・ベンチ外16名の現実的トップチーム編成）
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

// 所属選手の上限枠（実質無制限の最大50名、常設ユースチーム最大10名）
const MAX_SQUAD_SIZE = 50;
const MAX_YOUTH_SQUAD_SIZE = 10;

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
    name: 'ダイレクトカウンター（堅守ロング速攻）',
    badge: 'DIRECT COUNTER',
    aim: '自陣に引き込んで守り、奪ったら前線の快足FWへ一撃ロングボール。',
    effect: '俊足を誇るアタッカーが輝く堅守速攻。強豪相手にも一撃で勝機を見出せ、90分を通じた体力消耗も抑えられる。',
    desc: '【ダイレクトカウンター（Direct Counter / 堅守ロング速攻）】狙い：自陣に引き込んで守り、奪ったら前線の快足FWへ一撃ロングボール。 ／ 特徴：俊足を誇るアタッカーが輝く堅守速攻。強豪相手にも一撃で勝機を見出せ、90分を通じた体力消耗も抑えられる。'
  },
  wingplay: {
    name: 'ワイドアタック（サイドアタック）',
    badge: 'WING PLAY',
    aim: '両翼（WG/SB/WB）の突破とクロスで中央密集を外から崩す。',
    effect: 'ウイングとサイドバックの突破力・クロス精度が鍵を握り、中央を固める相手の守備ブロックを外からこじ開ける。',
    desc: '【ワイドアタック（Wing Play / サイドアタック）】狙い：両翼（WG/SB/WB）の突破とクロスで中央密集を外から崩す。 ／ 特徴：ウイングとサイドバックの突破力・クロス精度が鍵を握り、中央を固める相手の守備ブロックを外からこじ開ける。'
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

// クラブ設備投資（3施設：Lv.1〜Lv.5）定義（単位：£1K）
const FACILITY_DEFINITIONS = {
  stadium: {
    id: 'stadium',
    emblem: CLUB_EMBLEM_MAP['stadium'],
    code: 'COMMERCIAL HUB',
    iconLabel: 'STADIUM HUB',
    name: 'スタジアム周辺・商業設備',
    maxLevel: 5,
    // Lv.1->2: £10M, Lv.2->3: £15M, Lv.3->4: £22M, Lv.4->5: £30M
    costs: [0, 10000, 15000, 22000, 30000],
    desc: 'スタジアム周辺の交通アクセス・物販コンコース・VIPラウンジを整備し、サポーター上限・グッズ物販効率・価格耐性を高めます（収容席数は「スタジアム・興行」の本拠地選択で変更）。',
    getEffectText: (lv) => {
      const tiers = [
        '標準設備（ファン上限+0 / 物販+0%）',
        '周辺整備（ファン上限+4,500 / 物販+6%）',
        '商業拡張（ファン上限+9,000 / 物販+12%）',
        '複合エリア（ファン上限+13,500 / 物販+18%）',
        '最高峰パーク（ファン上限+18,000 / 物販+24%）'
      ];
      return tiers[Math.min(4, Math.max(0, (lv || 1) - 1))];
    },
    getNextEffectText: (lv) => lv >= 5 ? '最高水準の商業・ホスピタリティ設備に到達済' : 'サポーター上限+4,500・即時+1,500人・物販効率+6%'
  },
  training: {
    id: 'training',
    emblem: CLUB_EMBLEM_MAP['training'],
    code: 'TRAINING & MEDICAL',
    iconLabel: 'TRAINING',
    name: 'トレーニング＆メディカル施設',
    maxLevel: 5,
    // Lv.1->2: £8M, Lv.2->3: £13M, Lv.3->4: £19M, Lv.4->5: £25M
    costs: [0, 8000, 13000, 19000, 25000],
    desc: '最新鋭のコンディショニング機器とスポーツ医科学ラボを導入し、若手選手の年間成長スピード向上と連戦時のコンディション維持・負傷予防を実現します。',
    getEffectText: (lv) => {
      const tiers = ['基本練習グラウンド', '強化フィジカル設備', '先進スポーツ医科学棟', 'エリート育成コンプレックス', '世界最高峰パフォーマンスラボ'];
      return tiers[Math.min(4, Math.max(0, (lv || 1) - 1))];
    },
    getNextEffectText: (lv) => lv >= 5 ? '最高水準の育成・医療体制に到達済' : '若手育成効率の向上 ＆ 蓄積疲労・負傷リスク軽減'
  },
  scouting: {
    id: 'scouting',
    emblem: CLUB_EMBLEM_MAP['scouting'],
    code: 'GLOBAL SCOUTING NET',
    iconLabel: 'SCOUTING',
    name: 'グローバルスカウト網',
    maxLevel: 5,
    // Lv.1->2: £5M, Lv.2->3: £10M, Lv.3->4: £15M, Lv.4->5: £20M
    costs: [0, 5000, 10000, 15000, 20000],
    desc: '欧州主要国・南米・アジア各地に専属スカウト網を張り巡らせ、移籍リストに上がる実力派ターゲットの幅とアカデミー発掘精度を引き上げます。',
    getEffectText: (lv) => {
      const tiers = ['国内中心ネットワーク', '近隣諸国スカウト派遣', '欧州主要リーグ常駐網', '大陸横断エリート情報網', '全世界リアルタイム発掘網'];
      return tiers[Math.min(4, Math.max(0, (lv || 1) - 1))];
    },
    getNextEffectText: (lv) => lv >= 5 ? '最高水準のスカウト網に到達済' : '欧州・各国リストアップ枠の拡大 ＆ 一流銘柄の発掘解禁'
  }
};

// ==========================================================================
// スタジアムプリセット・席別チケットランク・グッズ展開カタログ
// ==========================================================================

const STADIUM_PRESETS = [
  {
    id: 'heritage_ground',
    name: 'ヘリテージ・ブリック・グラウンド',
    styleLabel: '伝統レンガ建築',
    capacity: 20000,
    baseCapacity: 20000,
    buildCostK: 0,
    maintenancePerMatchK: 140,
    turnoutBonus: 0.00,
    ticketDemandBonus: 1.00,
    merchDemandBonus: 1.00,
    vipToleranceBonus: 0.00,
    supporterGrowthBonus: 15,
    seatShare: { goal: 0.34, back: 0.30, main: 0.28, vip: 0.08 },
    summary: '初期保有の堅実な伝統型スタジアム（固定20,000席）。維持費が低く安定経営に向きます。'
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
    summary: '急勾配スタンドで高い来場率を生む要塞（固定25,000席・建設費£18.0M）。ファン2.2万人超から好採算です。'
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
    summary: '広い物販コンコースを備える万能アリーナ（固定32,000席・建設費£45.0M）。維持費に見合う集客が必要です。'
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
    summary: '大型VIP設備を備えた近代ドーム（固定40,000席・建設費£80.0M）。空席が多いと高額維持費で赤字化します。'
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
    summary: 'メガクラブ級の超大型聖地（固定50,000席・建設費£130.0M）。維持費が極めて高く満員級ファン基盤が必須です。'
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
    elasticity: 0.85,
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
function formatMoney(kPounds) {
  if (typeof kPounds !== 'number' || Number.isNaN(kPounds)) return '£0';
  const rounded = Math.round(kPounds);
  if (rounded === 0) return '£0';
  const sign = rounded < 0 ? '-' : '';
  const absVal = Math.abs(rounded);

  if (absVal >= 1000) {
    const millions = absVal / 1000;
    return `${sign}£${millions.toFixed(1)}M`;
  }
  return `${sign}£${absVal.toLocaleString()}K`;
}

/**
 * 欧州基準の週給フォーマット（例: 25 -> 「£25k/週」、120 -> 「£120k/週」）
 */
function formatWage(kWage) {
  const rounded = Math.round(kWage || 0);
  if (rounded === 0) return '£0/週';
  return `£${rounded.toLocaleString()}k/週`;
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

// 胸スポンサー企業テンプレート（単位：£1K）
const SPONSOR_TEMPLATES = [
  { id: 'sp_global_fin', name: 'Apex Global Bank', sector: '国際金融', tier: 'top', baseAnnual: 18000, clBonus: 5000, titleBonus: 7000, relegationPenaltyPct: 45, minReputation: 6800, contractYears: 2, perkLabel: '高額年俸・大型ボーナス型' },
  { id: 'sp_airways', name: 'Britannia Airways', sector: '航空', tier: 'top', baseAnnual: 15000, clBonus: 4500, titleBonus: 6000, relegationPenaltyPct: 40, minReputation: 6000, contractYears: 3, perkLabel: '3年長期安定契約' },
  { id: 'sp_tech_core', name: 'Nexa Cloud Systems', sector: 'クラウドIT', tier: 'upper', baseAnnual: 10500, clBonus: 3500, titleBonus: 4500, relegationPenaltyPct: 35, minReputation: 4800, contractYears: 1, perkLabel: '1年短期・更新柔軟型' },
  { id: 'sp_motors', name: 'Veloce Motors UK', sector: '自動車', tier: 'mid', baseAnnual: 7500, clBonus: 2500, titleBonus: 3500, relegationPenaltyPct: 30, minReputation: 3800, contractYears: 2, perkLabel: '中堅安定バランス型' },
  { id: 'sp_energy', name: 'NorthSea Energy', sector: 'エネルギー', tier: 'mid', baseAnnual: 5500, clBonus: 2000, titleBonus: 2500, relegationPenaltyPct: 25, minReputation: 2800, contractYears: 2, perkLabel: '降格減額緩やか' },
  { id: 'sp_local_bet', name: 'Albion Heritage Co.', sector: '地域産業', tier: 'lower', baseAnnual: 3200, clBonus: 1200, titleBonus: 1800, relegationPenaltyPct: 15, minReputation: 1000, contractYears: 1, perkLabel: '1年短期・地域密着型' }
];

// 袖スポンサー企業テンプレート（単位：£1K）
const SLEEVE_SPONSOR_TEMPLATES = [
  { id: 'slv_nova_tel', name: 'Nova Telecom', sector: '通信', tier: 'top', baseAnnual: 5800, clBonus: 1800, titleBonus: 2400, relegationPenaltyPct: 40, minReputation: 6600, contractYears: 2, perkLabel: '2年主力袖契約' },
  { id: 'slv_metro_pay', name: 'Metro Pay', sector: 'フィンテック', tier: 'upper', baseAnnual: 4600, clBonus: 1600, titleBonus: 2200, relegationPenaltyPct: 35, minReputation: 5200, contractYears: 1, perkLabel: '1年短期・高ボーナス型' },
  { id: 'slv_vanguard', name: 'Vanguard Sport', sector: 'スポーツ用品', tier: 'mid', baseAnnual: 3400, clBonus: 1100, titleBonus: 1600, relegationPenaltyPct: 30, minReputation: 4000, contractYears: 2, perkLabel: '安定2年契約' },
  { id: 'slv_sterling_log', name: 'Sterling Logistics', sector: '物流', tier: 'mid', baseAnnual: 2500, clBonus: 800, titleBonus: 1200, relegationPenaltyPct: 25, minReputation: 3000, contractYears: 2, perkLabel: '堅実バランス型' },
  { id: 'slv_harbor_brew', name: 'Harbor Brew Co.', sector: '飲料', tier: 'lower', baseAnnual: 1800, clBonus: 600, titleBonus: 900, relegationPenaltyPct: 20, minReputation: 1800, contractYears: 1, perkLabel: '1年短期契約' },
  { id: 'slv_crown_wear', name: 'Crown Wear', sector: 'アパレル', tier: 'lower', baseAnnual: 1100, clBonus: 400, titleBonus: 600, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '降格影響軽微・1年契約' }
];

// 練習場・公式パートナー企業テンプレート（単位：£1K）
const TRAINING_SPONSOR_TEMPLATES = [
  { id: 'trn_apex_bio', name: 'Apex BioLab', sector: 'スポーツ科学', tier: 'top', baseAnnual: 4200, clBonus: 1200, titleBonus: 1800, relegationPenaltyPct: 35, minReputation: 6400, contractYears: 2, perkLabel: '練習場ネーミング権' },
  { id: 'trn_kinetix', name: 'Kinetix Tech', sector: 'データ解析', tier: 'upper', baseAnnual: 3300, clBonus: 1000, titleBonus: 1500, relegationPenaltyPct: 30, minReputation: 5000, contractYears: 1, perkLabel: '1年短期・更新柔軟型' },
  { id: 'trn_titan_nut', name: 'Titan Nutrition', sector: '栄養補助', tier: 'mid', baseAnnual: 2400, clBonus: 800, titleBonus: 1100, relegationPenaltyPct: 25, minReputation: 3800, contractYears: 2, perkLabel: '2年安定供給契約' },
  { id: 'trn_aegis_ins', name: 'Aegis Insurance', sector: '保険', tier: 'mid', baseAnnual: 1800, clBonus: 600, titleBonus: 800, relegationPenaltyPct: 20, minReputation: 2600, contractYears: 2, perkLabel: '堅実固定年額' },
  { id: 'trn_pulse_hyd', name: 'Pulse Hydration', sector: '飲料', tier: 'lower', baseAnnual: 1300, clBonus: 400, titleBonus: 600, relegationPenaltyPct: 15, minReputation: 1600, contractYears: 1, perkLabel: '1年短期契約' },
  { id: 'trn_midland', name: 'Midland Print', sector: '地域メディア', tier: 'lower', baseAnnual: 850, clBonus: 250, titleBonus: 400, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '地域パートナー・1年' }
];

// スタジアムパートナー企業テンプレート（単位：£1K）
const STADIUM_SPONSOR_TEMPLATES = [
  { id: 'std_arena_grp', name: 'Crown Arena Group', sector: '不動産', tier: 'top', baseAnnual: 5200, clBonus: 1400, titleBonus: 2000, relegationPenaltyPct: 30, minReputation: 6400, contractYears: 3, perkLabel: '3年長期・命名権契約' },
  { id: 'std_skyline', name: 'Skyline Construction', sector: '建設', tier: 'upper', baseAnnual: 4000, clBonus: 1200, titleBonus: 1600, relegationPenaltyPct: 25, minReputation: 5000, contractYears: 2, perkLabel: '施設連携バランス型' },
  { id: 'std_transit', name: 'Albion Rail & Transit', sector: '交通', tier: 'mid', baseAnnual: 2900, clBonus: 800, titleBonus: 1200, relegationPenaltyPct: 20, minReputation: 3600, contractYears: 2, perkLabel: 'ホーム集客ブースト' },
  { id: 'std_royal_sec', name: 'Royal Guard Security', sector: '警備', tier: 'mid', baseAnnual: 2100, clBonus: 600, titleBonus: 900, relegationPenaltyPct: 15, minReputation: 2400, contractYears: 1, perkLabel: '1年短期・安定運営' },
  { id: 'std_thames_est', name: 'Thames Estates', sector: '商業開発', tier: 'lower', baseAnnual: 1400, clBonus: 400, titleBonus: 600, relegationPenaltyPct: 10, minReputation: 1000, contractYears: 1, perkLabel: '地域商業連携' }
];

// 公式パートナー企業テンプレート（複数選択枠用：最大2社契約可）
const OFFICIAL_PARTNER_TEMPLATES = [
  { id: 'prt_zenith_cap', name: 'Zenith Capital', sector: '投資', style: 'signing', perkLabel: '契約時即金・1年短期' },
  { id: 'prt_velox_bev', name: 'Velox Energy Drink', sector: '飲料', style: 'match', perkLabel: 'ホーム入場・グッズ収入+4%' },
  { id: 'prt_aurora_tech', name: 'Aurora Analytics', sector: 'AI解析', style: 'bonus', perkLabel: '欧州・優勝成果ボーナス特化' },
  { id: 'prt_harbor_bank', name: 'Harbor Trust Bank', sector: '銀行', style: 'stable', perkLabel: '固定年額高め・2年長期安定' },
  { id: 'prt_meridian_air', name: 'Meridian Mobility', sector: 'モビリティ', style: 'balanced', perkLabel: '即金＋安定年額バランス' }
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
const SQUAD_NATIONALITY_RULES = {
  HOME_NATIONALITY: 'England',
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
  central_europe: {
    id: 'central_europe',
    name: '中欧・北欧 (GER/FRA/NED/DEN)',
    cost: 900,
    days: 21,
    nationalities: ['Germany', 'France', 'Netherlands', 'Belgium', 'Switzerland', 'Austria', 'Denmark', 'Norway', 'Sweden'],
    homeProb: 0.08,
    potentialBonus: 2,
    desc: '欧州主要育成国から完成度の高い万能タレントを発掘。'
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
const LONDON_DERBY_CLUB_IDS = [
  'northlondon_a', 'london_fc', 'northlondon_w', 'southlondon_p',
  'westlondon_c', 'westlondon_b', 'c01', 'c15', 'c17', 'c22'
];

const DERBY_MATCHUPS = [
  { a: 'manchester_b', b: 'manchester_r', key: 'manchester_derby', label: 'マンチェスター・ダービー', kind: 'derby', theme: 'gold', attendanceBoost: 0.16, fanWinMult: 1.8 },
  { a: 'northlondon_a', b: 'northlondon_w', key: 'north_london_derby', label: 'ノースロンドン・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.18, fanWinMult: 2.0 },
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
  { a: 'c03', b: 'c16', key: 'east_lancashire_derby', label: 'イーストランカシャー・ダービー', kind: 'derby', theme: 'crimson', attendanceBoost: 0.15, fanWinMult: 1.7 }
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

const SNS_DYNAMIC_DICTIONARY = {
  official: {
    career_start: {
      openings: [
        'クラブは新GMとして {gmName} 氏の就任を正式に発表いたします。',
        '{gmName} 新GMを迎え、新たなクラブ体制が本日より始動します。',
        '新シーズンに向けた強化部門の新体制として、{gmName} 氏がGMに就任しました。',
        '{club} の新たな一歩として、{gmName} GMによるチーム編成がスタートします。',
        'クラブの未来を託す新GM、{gmName} 氏の就任をお知らせいたします。'
      ],
      reasons: [
        '今シーズンの目標である「{targetLabel}」の達成に向け、スカッド編成と育成基盤の強化を加速させてまいります。',
        'チーム方針「{targetLabel}」を掲げ、現場スタッフと連携しながら堅実かつ野心的な補強を進めていきます。',
        'ファン・サポーターの皆様と共に「{targetLabel}」を実現すべく、新体制一丸となって準備を進めてまいります。',
        '中長期的な競争力向上と「{targetLabel}」の達成を見据え、新シーズンの戦いに挑みます。',
        '戦術面と編成面の両輪を磨き上げ、目標「{targetLabel}」へ向けた歩みを確かなものにしてまいります。'
      ],
      closings: [
        '引き続き熱いご声援をよろしくお願いいたします。',
        'サポーターの皆様と共に新しい歴史を築いてまいります。',
        '今シーズンもスタジアムでの熱い後押しをお待ちしております。',
        '今後のチーム情報にもぜひご注目ください。',
        'クラブ一丸となって開幕へ向けた準備を進めてまいります。'
      ],
      tags: ['#新体制始動', '#新GM就任', '#シーズン開幕']
    },
    match_win: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} で勝利を収めました。',
        'フルタイム。{comp} で {opp} を {score} で破り、勝点3を獲得しました。',
        '{comp} の {opp} 戦は {score} での白星となりました。',
        '試合終了のホイッスル。{opp} との一戦を {score} で制しています。',
        '90分間の激闘を制し、{comp} {opp} 戦で {score} の勝利を飾りました。'
      ],
      reasons: [
        'ここまでリーグ第{rank}位（勝点{pts}）につけており、{attendanceText}が選手たちの力強い背中を押しました。',
        '攻守の規律を保ちながら勝ち切ったことで、順位は第{rank}位（勝点{pts}）となりました。',
        '選手たちがピッチで全力を出し切り、現在{streak}試合連続の好結果とともに第{rank}位（勝点{pts}）へ歩を進めています。',
        '{attendanceText}の熱気の中で集中力を維持し、価値ある勝点3を積み上げました。',
        'チーム全体で狙い通りのゲーム運びを見せ、第{rank}位（勝点{pts}）で次戦へ向かいます。'
      ],
      closings: [
        '現地・画面越しでの熱い応援に心より感謝申し上げます。',
        'この勝利を糧に、次節へ向けて最善の準備を進めてまいります。',
        '引き続き {club} への力強いご声援をお願いいたします。',
        '勝利の勢いをそのままに、次の試合も共に戦いましょう。',
        '選手たちのリカバリーを進め、次戦でのさらなる飛躍を目指します。'
      ],
      tags: ['#勝利', '#試合結果', '#Win']
    },
    match_draw: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} の引き分けとなりました。',
        'フルタイム。{opp} との {comp} は {score} で勝点1を分け合っています。',
        '{comp} の {opp} 戦は終盤まで白熱の展開となり、{score} のドローで終えました。',
        '試合終了。アウェイ・ホーム問わず全力で挑んだ {opp} 戦は {score} となりました。',
        '{opp} との一戦は互いに譲らず、{score} のスコアでタイムアップを迎えました。'
      ],
      reasons: [
        '勝点1を加え、現在のリーグ順位は第{rank}位（勝点{pts}）となっています。',
        '拮抗した展開の中で粘り強く戦い抜き、勝点を {pts} に伸ばしました。',
        '課題と収穫の双方が見えた90分間を経て、チームは現在第{rank}位につけています。',
        '厳しい日程の中で最低限の勝点を確保し、次の試合へ視線を向けています。',
        '選手たちは最後までゴールを目指し、勝点{pts}・第{rank}位としてシーズンを進めます。'
      ],
      closings: [
        '次節での勝利を目指し、トレーニングに励んでまいります。',
        '最後まで後押しをいただいたサポーターの皆様に感謝申し上げます。',
        'この勝点1を次へ繋げるべく、チーム一丸で修正を図ります。',
        '次戦も変わらぬご声援をよろしくお願いいたします。',
        'さらなる精度向上へ向け、次節へ準備を進めてまいります。'
      ],
      tags: ['#試合結果', '#勝点1', '#次戦必勝']
    },
    match_loss: {
      openings: [
        '試合終了。{comp} {opp} 戦は {score} での敗戦となりました。',
        'フルタイム。{comp} で {opp} に {score} と一歩及ばず悔しい結果となりました。',
        '{opp} との {comp} は {score} でタイムアップを迎え、勝点を伸ばすことができませんでした。',
        '試合終了。{opp} 戦は {score} という厳しい結果に終わりました。',
        '90分を通じて勝利を目指しましたが、{comp} {opp} 戦は {score} で敗れました。'
      ],
      reasons: [
        '現在リーグ第{rank}位（勝点{pts}）となっており、勝敗を分けた細部の修正が急務となります。',
        '悔しい結果を正面から受け止め、現在の第{rank}位（勝点{pts}）から巻き返しを図る必要があります。',
        '多くのご声援に応えることができず申し訳ありません。内容を精査し次戦での改善を誓います。',
        '厳しい戦いが続いていますが、選手・スタッフともに下を向かず第{rank}位からの浮上を目指します。',
        '失点場面や攻撃の精度を徹底的に見直し、再び勝利を届けられるよう立て直します。'
      ],
      closings: [
        '苦しい時こそ皆様の声援が最大の力になります。次節もよろしくお願いいたします。',
        '必ずや修正を果たし、次の試合で強い姿勢をお見せします。',
        '現地まで駆けつけてくださったサポーターの皆様に深く御礼申し上げます。',
        '次節での勝利を目指し、明日から再び全力で取り組んでまいります。',
        '応援してくださるすべての皆様へ勝利を届けられるよう精進します。'
      ],
      tags: ['#試合結果', '#切り替え', '#次戦勝利へ']
    },
    club_update: {
      openings: [
        'リーグ戦の折り返しや過密日程を見据え、チームは本日もトレーニングセッションを実施しました。',
        'トップチームは次節に向け、高い強度と集中力を保ちながら調整を続けています。',
        'シーズンが進む中、現在のチームはリーグ第{rank}位（勝点{pts}）に位置しています。',
        '次節の一戦に向け、選手・スタッフが一丸となって戦術確認を行いました。',
        'クラブの目標「{targetLabel}」の達成に向け、日々の練習から競争意識を高めています。'
      ],
      reasons: [
        'ここまでの成績は勝点{pts}・得失点差{gd}となっており、{manager} 監督のもとで攻守の連携をさらに深めています。',
        '直近の戦いぶりを振り返りつつ、コンディション管理とセットプレーの精度向上に重点を置いています。',
        '若手からベテランまで出場機会を狙う姿勢が強く、ピッチ内に健全な競争が生まれています。',
        '離脱選手の早期復帰に向けたサポートも進めながら、スカッド全体の総合力で次戦に臨みます。',
        'ホーム・アウェイを問わず安定した戦いを続けるため、細かなポジショニングのすり合わせを入念に行いました。'
      ],
      closings: [
        '週末の一戦でも熱い応援をよろしくお願いいたします。',
        'クラブ一丸で次なる勝点3を掴み取りにまいります。',
        '引き続き {club} への温かいサポートをお願いいたします。',
        'スタジアムで皆様にお会いできるのを楽しみにしております。',
        '最高の準備を整えて次のキックオフを迎えます。'
      ],
      tags: ['#トレーニング', '#クラブ近況', '#次戦へ']
    },
    signing: {
      openings: [
        'このたび {player} 選手（{pos}・{age}歳）の{dealText}が決定いたしました。',
        '{club} は {player} 選手の{dealText}について正式に合意に達したことを発表します。',
        '新戦力として {player} 選手（{pos}）が{dealText}で加わることになりました。',
        'クラブは補強ポイントであった {pos} に {player} 選手を{dealText}で迎え入れます。',
        '{player} 選手が{dealText}にて {club} の一員となることが決まりました。'
      ],
      reasons: [
        '高いクオリティと戦術理解度を兼ね備えており、目標「{targetLabel}」の達成へ向けた大きな推進力となります。',
        '{manager} 監督の戦術に高い適性を持つ {age} 歳のタレントであり、即戦力としての活躍が期待されます。',
        'スカウト部門とフロントが長期的に評価してきた選手であり、スカッドの層を厚くする重要な補強です。',
        '攻守両面での貢献が期待されており、既存の主力選手との融合によってチームの完成度が一段と高まります。',
        'メディカルチェックおよび契約手続きはすべて完了しており、間もなくチームへ合流する予定です。'
      ],
      closings: [
        '{player} 選手への温かい歓迎と熱いご声援をよろしくお願いいたします。',
        '新しい背番号を背負う {player} 選手の活躍にどうぞご期待ください。',
        'サポーターの皆様、新戦力への熱い後押しをお願いいたします。',
        'ピッチ上での一日も早い躍動を楽しみにお待ちください。',
        'クラブの新たな力となる {player} 選手を温かくお迎えください。'
      ],
      tags: ['#新加入', '#公式発表', '#補強']
    },
    youth: {
      openings: [
        'アカデミー出身の {player} 選手（{pos}・{age}歳）がトップチームへ昇格し、プロ契約を締結しました。',
        '育成組織で成長を遂げた {player} 選手が、本日付でトップチームの一員となります。',
        '生え抜きの期待株、{player} 選手（背番号 #{squadNo}）のトップチーム昇格をお知らせいたします。',
        'ユースカテゴリで傑出したパフォーマンスを示した {player} 選手が、念願のプロ契約を結びました。',
        'クラブの育成哲学を体現する {player} 選手（{pos}）が、トップチームのスカッドに加わります。'
      ],
      reasons: [
        '背番号 #{squadNo} を背負い、日々のトレーニングからトップチームの激しいポジション争いに挑みます。',
        'アカデミー指導陣からも高く評価されてきた逸材であり、今後のクラブを担う存在として大きな期待が寄せられています。',
        '{age} 歳という若さながら落ち着きと推進力を備えており、シーズン終盤へ向けて貴重な戦力となる見込みです。',
        'クラブの DNA を知る生え抜き選手の合流は、チーム全体に新鮮な活力をもたらします。',
        'すでにトップチームの練習にも参加しており、指導陣の信頼を勝ち取っての正式昇格となりました。'
      ],
      closings: [
        '生え抜きの若き才能 {player} 選手への温かい応援をよろしくお願いいたします。',
        '背番号 #{squadNo} の躍動にご期待ください。',
        'これからの成長をぜひスタジアムで見守っていただければ幸いです。',
        'クラブの未来を担う新星に熱い後押しをお願いいたします。',
        'トップチームでのデビューの瞬間をお楽しみに。'
      ],
      tags: ['#アカデミー昇格', '#生え抜き', '#プロ契約']
    },
    manager_appointed: {
      openings: [
        'トップチームの新監督として {manager} 氏が就任することが正式に決定しました。',
        'クラブは {manager} 氏を新たな指揮官として迎え入れることを発表いたします。',
        '新監督に {manager} 氏が就任し、本日からチームの指揮を執ることとなりました。',
        '豊富な戦術眼と指導実績を持つ {manager} 氏が、{club} の新監督に決まりました。',
        '新体制のリーダーとして {manager} 監督の就任をお知らせいたします。'
      ],
      reasons: [
        '得意陣形 {formation} と「{myTactic}」を軸にしたスタイルで、目標「{targetLabel}」の達成を目指します。',
        '{myTactic} をベースとした緻密なチーム作りに定評があり、現有戦力のポテンシャルを最大限に引き出します。',
        'フロントのビジョンと完全に一致した哲学を持っており、攻守に明確なアイデンティティを植え付けていく方針です。',
        '選手の個性を生かす {formation} の運用に長けており、すぐに戦術の落とし込みへ着手します。',
        '長期的な成長と目先の勝利を両立させる手腕に期待がかかります。'
      ],
      closings: [
        '{manager} 新監督のもとで戦う {club} に、引き続き熱いご声援をお願いいたします。',
        '新たな指揮官と共にさらなる高みを目指してまいります。',
        '新監督の初陣にもぜひご期待ください。',
        'サポーターの皆様と新しいスタイルを共有できる日を楽しみにしています。',
        '新体制への力強い後押しをよろしくお願いいたします。'
      ],
      tags: ['#新監督就任', '#新体制', '#戦術']
    },
    commercial: {
      openings: [
        '今シーズンのホーム本拠地を「{stadium}」（収容 {capacity} 席）に確定いたしました。',
        '今季の興行拠点として「{stadium}」を使用することが正式決定しました。',
        'ホームスタジアム「{stadium}」（{capacity} 席規模）における今季の運営プランが確定しました。',
        'サポーターの皆様をお迎えする今季の本拠地「{stadium}」の稼働体制を発表いたします。',
        '「{stadium}」を舞台とする今シーズンのチケットおよびマッチデー企画が始動します。'
      ],
      reasons: [
        '収容 {capacity} 席のスタジアムに最適なチケット・グッズ施策を組み合わせ、最高の観戦環境を提供してまいります。',
        'チーム強化とクラブ収益の両立を図るべく、集客とホスピタリティの両面から魅力あるホームゲームを演出します。',
        'ホームでの勝率を高めるためにも、スタジアムの一体感を最大化できる運営計画を整えました。',
        '地域とサポーターの皆様に愛されるホーム空間づくりを通じ、クラブの持続的な成長を支えていきます。',
        '開幕に向けた装飾やイベント準備も順調に進んでおり、皆様をお迎えする準備が整いました。'
      ],
      closings: [
        '今シーズンも「{stadium}」をチームカラーに染め上げてください。',
        'ホームゲームでの熱いご来場を心よりお待ちしております。',
        '満員のスタンドと共に勝利を掴み取りましょう。',
        '詳細なチケット販売情報は順次お知らせいたします。',
        'ホーム開幕戦で皆様とお会いできるのを楽しみにしております。'
      ],
      tags: ['#スタジアム', '#ホームゲーム', '#興行計画']
    },
    milestone: {
      openings: [
        'クラブの新たな記録として、#{squadNo} {player} 選手が「{milestoneTitle}」を達成しました。',
        '{player} 選手が「{milestoneTitle}」の偉業に到達したことをお知らせいたします。',
        '長年にわたりチームを支え続ける {player} 選手が、ついに「{milestoneTitle}」を達成しています。',
        '歴史に名を刻む節目の記録、「{milestoneTitle}」を {player} 選手が達成しました。',
        'クラブの顔ともいえる #{squadNo} {player} 選手が、「{milestoneTitle}」という大台に到達しました。'
      ],
      reasons: [
        '日々のたゆまぬ努力とプロフェッショナリズムが実を結び、サポーターの記憶に深く刻まれる記録となりました。',
        'ピッチ内外での献身的な姿勢は若手選手の手本であり、クラブにとっても誇らしい瞬間です。',
        'ここまでの道のりを支えてくださったすべてのファン・サポーターの皆様と共にこの記録を祝いたいと思います。',
        '高い安定感を維持しながら積み上げてきた数字は、チームへの揺るぎない貢献の証です。',
        'この偉大な通過点にとどまらず、さらなる記録更新へ向けて歩みを続けます。'
      ],
      closings: [
        '{player} 選手への盛大な祝福の拍手をよろしくお願いいたします。',
        '今後のさらなる記録更新と活躍にご期待ください。',
        '歴史を塗り替え続ける背番号 #{squadNo} に熱いエールをお送りください。',
        'これからもクラブと共に輝かしい記録を積み上げてまいります。',
        '節目の瞬間を共に祝っていただきありがとうございます。'
      ],
      tags: ['#偉業達成', '#クラブ記録', '#マイルストーン']
    },
    retirement: {
      openings: [
        '通算 {apps} 試合出場・{goals} 得点を記録した {player} 選手が、今季限りで現役を引退いたします。',
        'クラブの黄金期と苦難の時を支え続けたレジェンド、{player} 選手の現役引退を発表いたします。',
        '長きにわたりユニフォームに袖を通してきた {player} 選手が、今シーズンをもってスパイクを脱ぐこととなりました。',
        '通算 {apps} 試合にわたりピッチで戦い抜いた {player} 選手が、現役生活に幕を下ろします。',
        'クラブの象徴である {player} 選手が、今季終了をもって現役から退く決断を下しました。'
      ],
      reasons: [
        '{retiredNote}',
        'ピッチで示した闘志と通算 {goals} ゴールという実績は、クラブの歴史に永遠の輝きとして残ります。 {retiredNote}',
        '若手選手の良き兄貴分としても計り知れない影響を与え続け、チームの文化を築き上げました。 {retiredNote}',
        'どんな局面でもチームを鼓舞し続けた {player} 選手の功績に対し、クラブとして最大限の敬意を表します。 {retiredNote}',
        '通算 {apps} 試合という数字の重みは、そのままサポーターへの誠実さの証です。 {retiredNote}'
      ],
      closings: [
        '{player} 選手のこれまでの多大なる貢献に心より感謝申し上げます。',
        '新たな人生のステージでのご多幸と成功をクラブ一同祈念しております。',
        'レジェンドの功績を胸に、クラブはこれからも前進し続けます。',
        '最後の瞬間まで背番号への熱い声援をよろしくお願いいたします。',
        '本当にありがとうございました、レジェンド。'
      ],
      tags: ['#レジェンド引退', '#永久欠番', '#感謝']
    },
    championship: {
      openings: [
        'CHAMPIONS。{club} が Season {season} リーグ優勝を達成しました。',
        'ついに頂点へ。{club} が Season {season} の王座を勝ち取りました。',
        '歓喜の瞬間。Season {season} のリーグタイトルは {club} の手に渡りました。',
        '長き戦いを制し、{club} が Season {season} のチャンピオンに輝きました。',
        '歴史的偉業。{club} が Season {season} リーグ戦をトップで駆け抜けました。'
      ],
      reasons: [
        '選手たちの献身、{manager} 監督の指揮、フロントの戦略、そして何よりサポーターの熱い声援が一つに結びついた結果です。',
        '苦しい試合も全員で乗り越え、揺るぎないチームワークで栄冠を掴み取りました。',
        '開幕から掲げた目標を最高の形で結実させ、クラブ史に新たな黄金の1ページを刻みました。',
        'ピッチ上で全力を尽くした全選手と支えてくださったすべての関係者に、心からの賛辞を贈ります。',
        'どんなアウェイでも響き渡った皆様のチャントが、王座獲得への最大の原動力となりました。'
      ],
      closings: [
        'この最高の瞬間をすべてのファン・サポーターと共に分かち合います。',
        '皆様、本当にありがとうございました。我々がチャンピオンです。',
        '誇り高きクラブの新たなタイトルを存分に祝いましょう。',
        'これからもさらに強い {club} を目指して歩み続けます。',
        '忘れられないシーズンを共にしていただき感謝申し上げます。'
      ],
      tags: ['#CHAMPIONS', '#リーグ優勝', '#王座獲得']
    },
    season_review: {
      openings: [
        'Season {season} 総括。{divLabel} 最終順位は第{rank}位で全日程を終了しました。',
        'Season {season} の戦いが幕を閉じ、{club} は {divLabel} 第{rank}位でフィニッシュしました。',
        '全試合を終え、Season {season} は {divLabel} 第{rank}位という結果になりました。',
        '一年間の激闘が終了。Season {season} の最終成績は {divLabel} 第{rank}位となりました。',
        'Season {season} を支えてくださった皆様へ。最終順位第{rank}位でシーズンを締めくくりました。'
      ],
      reasons: [
        '{cmvpName} の躍動をはじめ多くの選手が輝きを放ち、年間ベスト11にも {best11Count} 名が選出されました。',
        'シーズンを通じて {best11Count} 名がベスト11に名を連ねるなど、チームの競争力と成果が随所に表れました。',
        '目標への挑戦を通じて得た経験と、年間ベスト11選出 {best11Count} 名という確かな実力を来季へ繋げます。',
        '喜びも悔しさも共有した1年間を経て、すでにフロントと指導陣は来季のさらなる躍進を見据えています。',
        '{cmvpName} をはじめとする主力と若手の融合により、確かな手応えを掴んだシーズンとなりました。'
      ],
      closings: [
        '1年間、熱いご声援を本当にありがとうございました。来季も共に戦いましょう。',
        'オフシーズンのチーム編成にもどうぞご注目ください。',
        '変わらぬ愛とサポートにクラブ一同深く御礼申し上げます。',
        'さらなる飛躍を遂げた姿で新シーズンにお会いしましょう。',
        '来季のさらなる高みへ向けて、すでに準備は始まっています。'
      ],
      tags: ['#SeasonReview', '#シーズン総括', '#感謝']
    },
    window_closed: {
      openings: [
        '{windowLabel} が閉幕し、今シーズンの登録スカッドが正式に確定いたしました。',
        '{windowLabel} の全移籍手続きが完了したことをお知らせいたします。',
        '熾烈な移籍市場が終了。{windowLabel} を経て新たなスカッドが完成しました。',
        '{windowLabel} の締め切りを迎え、クラブの補強・編成作業が一区切りとなりました。',
        '{windowLabel} が無事終了し、これからの戦いを共に抜くメンバーが出揃いました。'
      ],
      reasons: [
        '今ウィンドウでは加入 {inCount} 名、放出・退団 {outCount} 名の動きがあり、現在のチーム構成が固まりました。',
        '加入 {inCount} 名の新戦力を迎え入れ、放出 {outCount} 名を見送ったうえで目標達成への最適解を整えました。',
        'フロント・スカウト陣の尽力により加入 {inCount} 名・退団 {outCount} 名の取引を終え、バランスの取れた布陣となりました。',
        '既存の核となる選手たちに加え、新加入 {inCount} 名のエネルギーが融合する新スカッドで後半戦へ挑みます。',
        '限られた時間と予算の中で最善を尽くし、加入 {inCount} 名・放出 {outCount} 名の結果でウィンドウを閉じました。'
      ],
      closings: [
        '確定したメンバーへの熱いご声援を引き続きよろしくお願いいたします。',
        'このスカッドで目標の実現へ向けて全力で突き進みます。',
        '新戦力と既存選手の融合にどうぞご期待ください。',
        'ピッチ上での結果でサポーターの皆様の期待に応えてまいります。',
        '残りの試合もクラブ一丸となって戦い抜きます。'
      ],
      tags: ['#WindowClosed', '#スカッド確定', '#移籍市場終了']
    }
  },
  transfer: {
    shortlist_leak: {
      openings: [
        '関係者からの情報によると、{club} が {player}（{pos}・{age}歳）を獲得ターゲットリストへ正式にリストアップした模様だ。',
        '独自取材。{club} の強化部門が、補強候補として {player}（{pos}）のリスト登録を完了させたことが判明した。',
        '移籍市場に動き。{club} が {player}（{age}歳・{pos}）を新たな獲得リストの主要ターゲットに加えたようだ。',
        'スカウト網からの最新リーク。{club} は {pos} の戦力強化に向け、{player} の獲得調査を一段と本格化させている。',
        '{club} の強化部内部で、{player}（{pos}）の名前が獲得候補ショートリストの筆頭級として浮上している。'
      ],
      reasons: [
        '{manager} 監督の志向する「{myTactic}」との適合性が高く評価されており、市場価値はおよそ {fee} 前後と見積もられている。',
        '現在の陣容で手薄になりやすい {pos} の層を厚くする狙いがあり、契約状況や獲得条件の精査が進められている段階だ。',
        '年齢 {age} 歳という伸びしろと即戦力性のバランスがフロントの補強方針と合致し、オファー提示のタイミングを窺っている。',
        '複数回にわたりスカウトが視察を重ねており、今後の市場動向次第では具体的な打診へ移行する可能性が高い。',
        'クラブが掲げる「{targetLabel}」の達成に向けたピースとして、リスト入りは自然な流れと言えるだろう。'
      ],
      closings: [
        '正式オファーに踏み切るのか、交渉テーブルの今後の動きに注目が集まる。',
        '他クラブとの競合も予想されるだけに、{club} の素早い決断が鍵を握りそうだ。',
        'このターゲット登録がウィンドウ内の電撃移籍へ繋がるか要注目。',
        '続報が入り次第、交渉の進展をお伝えしていく。',
        '強化部の手腕が問われる重要な案件として動向を追い続けたい。'
      ],
      tags: ['#移籍噂', '#ターゲット情報', '#市場動向']
    },
    outgoing_offer_leak: {
      openings: [
        '交渉進展の情報。{club} が {player}（{pos}）の獲得に向け、{fee} 規模の正式オファーを提示したことが明らかになった。',
        '移籍交渉が具体化。{club} はターゲットである {player} の獲得へ、{fee} の条件でクラブ間協議に入っている。',
        'メルカート速報。{club} の強化部が {player}（{age}歳）獲得のため {fee} のオファーを送付し、返答を待っている模様。',
        '関係者筋によれば、{club} は {player} 獲得交渉を前進させるべく、{fee} を軸とした条件提示を行ったという。',
        '一気に動くか。{club} が {pos} の主力候補として {player} に {fee} での正式アプローチを開始した。'
      ],
      reasons: [
        '保有元クラブは提示額や支払い条件を精査しており、{player} 本人も新天地でのプロジェクトに関心を示しているとの見方がある。',
        '{club} 側は目標「{targetLabel}」に向けて早期決着を望んでおり、条件面での歩み寄りが最大の焦点となっている。',
        '監督の求める戦術ピースに完全に合致する人材とあって、フロントも予算の許す範囲で本腰を入れて動いている。',
        '交渉の行方は保有クラブの最終判断に委ねられており、数日以内にも大きな進展を迎える可能性がある。',
        '獲得に成功すれば今ウィンドウ最大の目玉補強となり得るだけに、交渉スタッフの粘り強い折衝が続く。'
      ],
      closings: [
        'クラブ間の合意に達するまであと一歩か。合意報道を待ちたい。',
        '金額面での折り合いがつけば、一気に契約完了へ向かう見通しだ。',
        '今ウィンドウの行方を占う注目のディールとして引き続き追っていく。',
        'サポーターにとっても目が離せない緊迫の交渉が続いていく。',
        '最終合意か破談か、回答期限に向けた駆け引きが山場を迎える。'
      ],
      tags: ['#移籍交渉', '#オファー情報', '#メルカート']
    },
    incoming_offer_leak: {
      openings: [
        '主力流出の危機か。{club} の {player}（{pos}）に対し、{buyer} から {fee} の獲得オファーが届いた模様だ。',
        '他クラブが接触。{buyer} が {club} に所属する {player} の獲得を狙い、{fee} 規模の条件を提示してきた。',
        '市場に激震。{player} に対し {buyer} が本腰を入れて獲得へ動き出し、{club} に正式な打診を行っているという。',
        '注目の動向。{club} のキーマン {player} を巡り、{buyer} が {fee} のオファーで引き抜きを画策中だ。',
        'スカウト筋からの情報によれば、{buyer} は {player}（{age}歳）に熱視線を送っており、獲得オファーを提出したようだ。'
      ],
      reasons: [
        '主力としてチームを支えてきた {player} だけに、{club} のフロントは売却に応じるか徹底抗戦するかの難しい判断を迫られている。',
        '提示された {fee} という金額はクラブ財政にとっても無視できない水準であり、代替候補の有無が判断材料になるだろう。',
        'すでにチーム内の競争力への影響を懸念する声もあり、{gmName} GMの交渉スタンスに大きな注目が集まっている。',
        '{player} の去就は今季の目標「{targetLabel}」の達成確率を左右するため、安易な手放しは避けたいところだが条件は魅力的だ。',
        '{buyer} 側は粘り強く条件改善も辞さない構えを見せており、ウィンドウ内の攻防が激化しそうだ。'
      ],
      closings: [
        '主力を守り抜くのか、あるいは資金化して再投資に踏み切るのか注目される。',
        '{club} フロントの回答が下される瞬間を注視したい。',
        'このオファーを巡る決断が、クラブの今季を左右する分岐点になり得る。',
        '他クラブからのさらなる横槍が入る可能性も含め、予断を許さない状況だ。',
        'ファンも固唾をのんで行方を見守っている。'
      ],
      tags: ['#移籍オファー', '#去就注目', '#引き抜き警戒']
    },
    expiring_contract: {
      openings: [
        '契約状況に注意。{club} の {player}（{pos}・{age}歳）は現行契約が残り {contractYears} 年となっており、他クラブが動向を注視している。',
        '契約延長か移籍か。契約残年数が {contractYears} 年に迫る {player} の去就を巡り、市場関係者の間で思惑が交錯し始めた。',
        '来季に向けた焦点。{club} に所属する {player} の契約は残り {contractYears} 年を切っており、複数のスカウトが状況をモニター中だ。',
        '契約更新の行方は。{player}（{pos}）の契約が残り {contractYears} 年となったことで、他クラブからの関心が高まっている模様だ。',
        '内部事情に詳しい筋によれば、残り契約 {contractYears} 年の {player} について、{club} は延長交渉と売却リスクの両面で検討を進めている。'
      ],
      reasons: [
        'このまま契約延長に至らなければ、次回の移籍市場で移籍金なしでの流出リスクや割安での売却を迫られる可能性がある。',
        '今季ここまでチームの核として機能しているだけに、早い段階での新契約締結が強化部の最優先課題の一つに挙げられる。',
        '他リーグのクラブもフリーまたはバーゲン価格での獲得機会を窺っており、先手を打った条件提示が求められる状況だ。',
        '給与バランスやPSRへの配慮も必要な中で、{player} 側が納得する昇給・年数条件を提示できるかが焦点となる。',
        '契約残 {contractYears} 年というタイミングは選手側にとってもキャリアの転機であり、交渉のテーブルは緊張感を帯びている。'
      ],
      closings: [
        '契約延長で合意するのか、それとも現金化への舵を切るのか。早急な決断が待たれる。',
        'ファンとしては一日も早い契約更新の公式リリースを望むところだろう。',
        '水面下での代理人との折衝が今後のタイムラインを賑わせそうだ。',
        '中長期的な編成プランを左右する契約問題として注視したい。',
        '次なる交渉の動きが入り次第、改めてお伝えする。'
      ],
      tags: ['#契約延長', '#去就動向', '#フリー移籍警戒']
    },
    signing_done: {
      openings: [
        'ディール成立。{club} が {player}（{pos}・{age}歳）を{dealText}で獲得することで最終合意に達した。',
        '完全合意の報。{player} の {club} への{dealText}が決定し、書類上の手続きもすべて完了している。',
        '補強完了。かねてより動いていた {player} の獲得交渉がまとまり、{club} への{dealText}が成立した。',
        '市場速報。{club} が {pos} の注目株 {player} を{dealText}で射止めることに成功した。',
        '決着。{player}（{age}歳）の {club} 加入が正式に決まり、新天地での挑戦がスタートする。'
      ],
      reasons: [
        '市場の競争が激しい中で粘り強く条件をまとめ上げ、{manager} 監督の戦術にフィットする人材を確保した点は大きい。',
        '移籍金・条件面ともに合理的な落とし所に収まっており、スカッドの弱点を的確に補う補強として評価できる。',
        '獲得に動いた他のライバルクラブを出し抜くスピード決着であり、強化部門の交渉力が光った形だ。',
        '契約期間や給与体系もクラブの財務計画に収まっており、中長期的な資産価値の上昇も見込める。',
        'すでにメディカルチェックも問題なく通過しており、即座に新天地での練習へ合流する見通しだ。'
      ],
      closings: [
        'この補強がリーグ第{rank}位からのさらなる躍進に繋がるか注目したい。',
        '今後の移籍市場で {club} がさらに別ポジションへ動くのかも気になる点だ。',
        '完成度の高い補強として業界内でもポジティブに受け止められている。',
        '新戦力のピッチ上のパフォーマンスを楽しみに待ちたい。',
        'ウィンドウ終了までにさらなる動きがあるか引き続き追っていく。'
      ],
      tags: ['#移籍成立', '#HereWeGo', '#補強完了']
    },
    departure_done: {
      openings: [
        '移籍決定。{club} に所属していた {player}（{pos}）が {buyer} へ加入することで決着した。',
        '放出完了の報。{player} が {club} を離れ、{buyer} へと移籍する取引が正式に成立した。',
        '別れの時。{club} の {player} が新天地 {buyer} への移籍を決め、クラブを去ることとなった。',
        '市場ニュース。{player} の {buyer} への移籍が成立し、取引額は {fee} 規模と報じられている。',
        '退団決定。{player} が次のステップとして {buyer} でのプレーを選択したことが明らかになった。'
      ],
      reasons: [
        '{club} は今回の移籍により {fee} の資金を確保しており、その余力をどう後釜補強へ再投資するかが次の焦点だ。',
        '出場機会やキャリアの段階を踏まえた双方納得の決断であり、クラブ財政の健全化にも寄与する取引となった。',
        '選手放出で生まれた人件費枠と資金を活かし、強化部はすでに次のターゲットリストに目を向けている模様だ。',
        'チームへのこれまでの貢献は大きく、{buyer} でも主力としての活躍が期待されている。',
        '編成上のバランスを見直す一環でもあり、残されたスカッド内の序列変化にも影響を与えそうだ。'
      ],
      closings: [
        '獲得資金を元手に電撃的な後釜補強に動くのか、今後の市場に目を凝らしたい。',
        '{player} の新天地での活躍と、{club} の次なる一手に注目が集まる。',
        'この放出が吉と出るか凶と出るかは、ウィンドウ閉幕までの補強次第だろう。',
        'チーム編成の新陳代謝が進む中、次のターゲット情報に期待したい。',
        '市場関係者の間でも理にかなった取引との見方が広がっている。'
      ],
      tags: ['#移籍決定', '#放出情報', '#再投資']
    },
    deadline_alert: {
      openings: [
        'デッドラインデイ突入。閉幕まで残された時間はわずかとなり、各クラブの電話回線がフル稼働している。',
        '市場閉幕のカウントダウン。{club} の補強デスク周辺でも最後の交渉が慌ただしく動いているとの情報が入った。',
        '移籍最終日の大詰め。駆け込みでの登録書類提出を目指し、複数案件の調整が最終局面を迎えている。',
        'タイムリミット目前。各クラブが最後のピースを求めて最後のオファーを飛び交わせている。',
        '最終日の緊張感が最高潮に達する中、{club} が最後の電撃ディールに動く可能性が囁かれている。'
      ],
      reasons: [
        'すでにリストアップされている選手への最終打診や、条件面でのわずかな譲歩を巡る折衝が深夜まで続く見通しだ。',
        '主力流出を防ぐ防衛線と、手薄なポジションの補強を天秤にかけながら、フロントは時間との戦いを強いられている。',
        'メディカルチェックの手配や選手登録手続きのデッドラインが迫る中、一瞬の判断遅れが破談に直結する時間帯だ。',
        '他クラブの玉突き移籍が連鎖反応を起こしており、予期せぬ好条件の選手が一気に市場へ放出される気配もある。',
        'ここまでの成績や怪我人の状況を踏まえ、最後の最後で保険となる戦力を確保するかどうかが最大の焦点となる。'
      ],
      closings: [
        'ウィンドウ終了の瞬間まで、一秒たりとも目が離せない展開が続く。',
        '土壇場でのサプライズ発表はあるのか、最新リークを待ちたい。',
        '時計の針が進むにつれ、各クラブの本気度が試される時間帯だ。',
        '登録完了のアナウンスが間に合うかどうかが最大の山場となる。',
        '歴史的なデッドラインの夜になるかもしれない。'
      ],
      tags: ['#DeadlineDay', '#移籍最終日', '#駆け込み移籍']
    }
  },
  media: {
    match_analysis_xg_win: {
      openings: [
        'データレビュー。{comp} {opp} 戦で {club} は {score} で勝利し、xG でも {myXg} 対 {oppXg} と相手を上回った。',
        '数値が証明する内容の差。{opp} 戦（{score}）のゴール期待値は {club} が {myXg}、相手が {oppXg} だった。',
        '戦術・データ両面での完勝か。{club} は {opp} に対し xG {myXg}（被xG {oppXg}）を記録し、{score} の白星を手にした。',
        'マッチレポート。{opp} を {score} で下した一戦は、xG差 {xgDiff} という数字がチームの優位性を鮮やかに物語る。',
        '分析コラム。{comp} で {opp} を破った {club} の勝因は、xG {myXg} を生み出した再現性の高い崩しにある。'
      ],
      reasons: [
        'ボール支配率 {myPoss}% の中で {myTactic} の狙いが機能し、相手の {oppTactic} に対して質の高いフィニッシュを量産した。',
        '{tacticMatchupNote} 前線への縦パスとペナルティエリア内への侵入回数が極めて多く、必然性のある勝利と評価できる。',
        '単なる結果論にとどまらず、被xG を {oppXg} に抑え込んだ組織守備の安定感も光る90分間だった。',
        '{manager} 監督が仕込んだ立ち位置の工夫が随所にハマり、決定機の質と量の両面で相手を圧倒する展開となった。',
        '現在リーグ第{rank}位・勝点{pts}につけるチーム力の高さが、この xG 数値にも明確に表れている。'
      ],
      closings: [
        'この攻撃の再現性を維持できれば、今後の上位戦線でも主導権を握り続けられるはずだ。',
        '結果と内容が完全に噛み合った理想的なゲームモデルとして高く評価したい。',
        '次節以降もこの xG パフォーマンスを継続できるかが注目ポイントになる。',
        '数字の裏付けがある勝利は、チームに揺るぎない自信をもたらすだろう。',
        'シーズン終盤に向けて極めてポジティブなデータが蓄積された。'
      ],
      tags: ['#xG分析', '#戦術レビュー', '#データ分析']
    },
    match_analysis_xg_upset: {
      openings: [
        '数字と結果のギャップに注目。{opp} 戦（{score}）の xG は {club} が {myXg}、相手が {oppXg} という興味深いスタッツとなった。',
        'スタッツが映す試合の綾。{comp} {opp} 戦は {score} で決着したが、xG では {myXg} 対 {oppXg} と数値上の優劣が揺れ動いた。',
        'データ視点の振り返り。{opp} との一戦（{score}）は、xG {myXg} 対 {oppXg} という内容面での課題と収穫を残した。',
        '決定力の明暗。{opp} 戦で記録された xG は {myXg} 対 {oppXg}、最終スコア {score} の裏側を紐解く。',
        'マッチアナリシス。{score} に終わった {opp} 戦だが、xG値 {myXg} 対 {oppXg} が示す通り試合構造には独特の歪みがあった。'
      ],
      reasons: [
        'ポゼッション率 {myPoss}% の中で {myTactic} と相手の {oppTactic} が激しくぶつかり合い、シュート局面の効率性が勝敗を左右した。',
        '{tacticMatchupNote} チャンスの創出数と実際のスコアに開きが生じた点については、フィニッシュの質やGKの貢献を精査する必要がある。',
        '勝負強さあるいは決定力不足といったミクロな精度が、期待値（xG差 {xgDiff}）と現実のスコアを大きく乖離させた格好だ。',
        '試合運びの主導権を握る時間帯と押し込まれる時間帯の振れ幅が大きく、ゲームコントロールの安定化が次節への宿題となる。',
        '現在第{rank}位（勝点{pts}）という立ち位置を踏まえると、内容面での確率を安定させるアプローチが不可欠だ。'
      ],
      closings: [
        'スコアだけに一喜一憂せず、xG データの示す兆候を次の試合設計へ活かせるかが鍵となる。',
        '決定機の確率論を味方につけられるか、{manager} 監督の次節の修正に注目したい。',
        '極端な振れ幅が続く前に、攻守の期待値バランスを整える作業が求められる。',
        '次戦では内容と結果のギャップを埋め、納得感のある勝点獲得を目指したいところだ。',
        'データが警告あるいは期待を告げる、非常に示唆に富む90分だった。'
      ],
      tags: ['#xGレポート', '#試合分析', '#決定力']
    },
    match_analysis_possession_tactic: {
      openings: [
        '戦術レポート。{opp} 戦（{score}）のポゼッション率は {club} が {myPoss}%（相手 {oppPoss}%）を記録した。',
        'ボール支配とゲームプラン。{comp} {opp} 戦は支配率 {myPoss}% 対 {oppPoss}% の構図のもとで {score} となった。',
        'スタイルが激突した {opp} 戦。{club} の「{myTactic}」が支配率 {myPoss}% を作り出し、{score} で90分を終えた。',
        '中盤の主導権争いに着目。{opp} との対戦（{score}）ではポゼッション率 {myPoss}% の中で戦術相性が色濃く出た。',
        'ピッチ上の力学を検証。{club} の {myPoss}% という支配率と xG {myXg} の関係から {opp} 戦（{score}）を分析する。'
      ],
      reasons: [
        '{tacticMatchupNote} 相手の「{oppTactic}」に対し、中盤の距離感とトランジションの速度が試合のテンポを決定づけた。',
        'ポゼッション {myPoss}% という数字以上に、どのエリアでボールを保持し誰にパスを通したかが xG {myXg}（相手 {oppXg}）に繋がっている。',
        '{manager} 監督の用意した {formation} の噛み合わせにより、サイドと中央の使い分けに明確な意図が感じられた。',
        '相手 {oppTactic} のプレス回避やカウンター対策に一定の工夫が見られた一方、消耗戦の中で終盤の運動量配分も問われた。',
        '戦術的な相性関係はシーズンを通じた勝点計算に直結するため、今回の {myPoss}% というデータは非常に価値が高い。'
      ],
      closings: [
        '相手スタイルに応じた柔軟な可変と立ち位置の調整が、第{rank}位からのさらなる躍進を支える。',
        '同じ戦術パターンの相手と再び相まみえる際、この90分のデータは大きな財産になるはずだ。',
        'ボールを握る時間も握られる時間も計算に入れた試合巧者ぶりへ期待がかかる。',
        '次節のマッチアップで {manager} 監督がどのような手札を切るか注目だ。',
        '戦術の成熟度が試される中盤戦以降、この知見が活きてくるだろう。'
      ],
      tags: ['#ポゼッション分析', '#戦術相性', '#フットボール論']
    },
    streak_analysis: {
      openings: [
        '順位表レビュー。現在 {club} は {comp} 第{rank}位（勝点{pts}・得失点差{gd}）に位置し、直近の勢いに注目が集まる。',
        'シーズンの流れを読む。第{rank}位につける {club} のここ数試合のトレンドは、現在のチーム状態を如実に映し出している。',
        'フォーム分析。{club} は現在 {streak} 試合の連続トレンドを記録しており、勝点{pts}・第{rank}位という成績を残している。',
        'リーグ順位と勢いの相関。第{rank}位（勝点{pts}）の {club} にとって、直近のパフォーマンス維持が最大のテーマだ。',
        '番記者コラム。勝点{pts}で第{rank}位を走る {club} のチーム状況には、数値面から見ても興味深い変化が起きている。'
      ],
      reasons: [
        '目標「{targetLabel}」の達成ラインを見据えると、連戦の中で勝点を取りこぼさない安定したベースラインの構築が欠かせない。',
        '攻撃陣の決定力と守備陣の連動性が噛み合えば上位陣とも互角以上に渡り合える一方、疲労の蓄積には警戒が必要だ。',
        '得失点差 {gd} という数字が示す通り、試合の入り方とリード時のゲームクローズの精度が今後の勝点を左右する。',
        'スカッド内のローテーションやベンチメンバーの底上げが、長いシーズンを乗り切る上での生命線になりつつある。',
        '直近の xG 推移を踏まえても、戦術の浸透度と選手間の距離感が勝敗トレンドに直結しているのは明らかだ。'
      ],
      closings: [
        '次節の直接対決を制して流れをさらに強固なものにできるか、注目の一週間が始まる。',
        '現在の第{rank}位から上を見据えるためにも、目の前の一戦一戦での着実な勝点積み上げが求められる。',
        'コンディションと戦術の噛み合わせを見極める、GMと監督の手腕に期待がかかる。',
        'シーズンの分岐点となり得る次節のピッチ上で、どんな反応を見せるか注視したい。',
        '安定したフォームの維持こそが、最終的に笑顔でシーズンを終える最短ルートとなる。'
      ],
      tags: ['#順位分析', '#フォームチェック', '#リーグ展望']
    },
    injury_impact: {
      openings: [
        'メディカル懸念。{club} で {player}（{pos}）が負傷により約 {injuryWeeks} 週間の戦線離脱となる見通しだ。',
        'スカッドに痛手か。主力として期待される {player} が離脱し、復帰まで {injuryWeeks} 週間ほど要する状況となった。',
        '現場の悩み。{pos} を主戦場とする {player} の離脱（見込み {injuryWeeks} 週間）は、{manager} 監督のプランに影響を与えそうだ。',
        '負傷者レポート。{club} の {player} が今後約 {injuryWeeks} 週間にわたり起用困難となり、代役の選定が急務となっている。',
        '戦術的影響を検証。{player}（離脱見込み {injuryWeeks} 週間）の不在期間を {club} はどう乗り切るつもりだろうか。'
      ],
      reasons: [
        '{player} が担っていた {pos} のタスクを既存メンバーで埋めるのか、それとも配列や {formation} の微調整に踏み切るのか判断が分かれる。',
        '控え選手の奮起やアカデミー若手の抜擢にとっては大きなチャンスでもあるが、強度の低下を最小限に抑える工夫が不可欠だ。',
        'これから迎える連戦の中で {injuryWeeks} 週間の離脱は重く、医療スタッフのサポートと練習強度の調整が鍵を握る。',
        '現在リーグ第{rank}位（勝点{pts}）につけるチームにとって、主軸を欠く間の勝点維持が目標「{targetLabel}」達成の分岐点になり得る。',
        '戦術の柔軟性が試される局面であり、{manager} 監督がどの選手に信頼を寄せるか練習場での動きに注目が集まっている。'
      ],
      closings: [
        'チーム全体の総合力でこのピンチを乗り越えられれば、復帰後の戦力はさらに厚みを増すはずだ。',
        'ピンチをチャンスに変える新戦力や若手の台頭に期待したい。',
        '負傷明けのコンディションを焦らず整えつつ、代役たちの奮闘を見守りたい。',
        '次節のスターティングイレブンにどんな変化が施されるのか注視しよう。',
        'フロントを含めたチーム全体の危機管理能力が試される数週間となる。'
      ],
      tags: ['#怪我情報', '#戦術影響', '#総力戦']
    },
    manager_pressure: {
      openings: [
        '指揮官を巡る視線。{club} の {manager} 監督（信頼度 {trust}% / ボード評価 {boardConf}%）に対し、周囲の空気が変化しつつある。',
        'ピッチ外の力学に注目。現在の順位第{rank}位を受け、{manager} 監督への信頼度 {trust}% という数字が重みを増している。',
        'クラブ内情分析。{club} のボード評価は {boardConf}%、指揮官の信頼度は {trust}% となっており、今後の結果が極めて重要だ。',
        '采配とフロントの距離感。目標「{targetLabel}」を掲げる {club} において、{manager} 体制の評価が議論の的となっている。',
        '指導陣レポート。{manager} 監督（{formation} / {myTactic}）のチーム作りについて、信頼度 {trust}% の現状を読み解く。'
      ],
      reasons: [
        'フロントによる介入の有無や直近の勝点推移が信頼関係に影響を与えており、ロッカールームの求心力を保つためにも結果が欲しい。',
        '掲げる「{myTactic}」の理想と現実の順位（第{rank}位）とのギャップをどう埋めるか、GMと監督の意思疎通が試されている。',
        'ボード信頼度 {boardConf}% を維持・回復させるには、ファンが納得する試合内容と確かな勝点の積み上げが何よりの特効薬になる。',
        '指揮官の戦術哲学を尊重して辛抱強く支えるのか、あるいは補強や方針転換でテコ入れするのか、フロントの決断が注目される。',
        '周囲の雑音を振り払う最も確実な方法はピッチ上での勝利であり、次節に向けた選手起用は大きなメッセージを持つ。'
      ],
      closings: [
        '監督とフロントの信頼関係が再び強固なものになるか、次なる一戦が試金石となる。',
        'クラブ全体が同じ方向を向いて「{targetLabel}」へ進めるか、正念場が続いている。',
        '指導陣と現場の一体感が試される重要なフェーズに入ったと見ていいだろう。',
        '次節の試合内容と指揮官のベンチワークから目が離せない。',
        'ボードとサポーターの期待に応える回答をピッチで示せるかに注目したい。'
      ],
      tags: ['#監督評価', '#クラブ分析', '#指揮官の去就']
    },
    signing_eval: {
      openings: [
        '補強評価コラム。{club} に{dealText}で加わった {player}（{pos}・{age}歳）は、現スカッドの質を押し上げる存在だ。',
        '移籍レビュー。{player} の {club} 加入は、戦術面・編成面の双方から見て非常に理にかなった動きと評価できる。',
        '新戦力プロファイル。{club} が迎え入れた {player}（{pos}）のプレースタイルが、チームに何をもたらすのか分析する。',
        '強化部の戦略を読み解く。{player}（{age}歳）の獲得は、長期目標「{targetLabel}」を見据えた的確なピース補完だ。',
        'スカウティング評。{club} へ加わった {player} の技術と運動量は、{manager} 監督のシステムで真価を発揮しそうだ。'
      ],
      reasons: [
        '{myTactic} を志向するチームにとって {pos} のクオリティ向上は急務であり、既存選手との併用や競争の激化もプラスに働く。',
        '{age} 歳という年齢を考慮すれば今後のさらなる成長と資産価値の上昇も見込め、フロントの投資判断は的確と言える。',
        '過密日程を乗り切る上で計算できる新戦力が加わった意味は大きく、攻撃・守備のバリエーションが一気に広がる。',
        '契約条件や財務規律のバランスを崩さずにこのクラスのタレントを射止めた点は、GMの交渉手腕の賜物だ。',
        'リーグの強度に適応するまで一定の時間は必要かもしれないが、長期的なリターンは極めて大きいと予想される。'
      ],
      closings: [
        '新天地でのデビュー戦、そしてチーム戦術にどう組み込まれるかが今から楽しみだ。',
        'この補強が第{rank}位からの上昇気流を生む起爆剤になるか注目したい。',
        'スカッド全体の競争力が引き上げられたことで、週末のスタメン争いも激化しそうだ。',
        '今シーズンのベスト補強候補に名乗りを上げる可能性を十分に秘めている。',
        'ファンの期待に応えるパフォーマンスを早期に見せてくれるはずだ。'
      ],
      tags: ['#補強評価', '#新戦力分析', '#移籍評']
    }
  },
  fan: {
    win_praise: {
      openings: [
        '{opp} 戦 {score} 勝ちきったあああ！最高すぎる週末！',
        '{score} で {opp} に勝利！最後の笛が鳴るまでマジで痺れた！',
        'きたきたきた！{comp} の {opp} 戦 {score} で勝点3ゲット！',
        '今日の {club} は別格の強さだったな、{opp} 相手に {score} は文句なし！',
        'っしゃあ！{opp} に {score} で快勝、スタジアムの雰囲気も最高だったんだろうな！'
      ],
      reasons: [
        'しかもスタッツ見たら xG {myXg}（相手 {oppXg}）だし、{player} のプレーがキレキレすぎて何度でも見返せるレベル。',
        '{myTactic} がバッチリ噛み合って支配率 {myPoss}% で主導権握れてたし、{player} の活躍には拍手しかない。',
        'これで第{rank}位（勝点{pts}）か、この勢いのまま連勝伸ばしていけたら夢が広がるぞ！',
        '現地組も画面前もお疲れさま！{player} を筆頭に全員のハードワークが報われて本当によかった。',
        '内容でも {opp} を上回っての勝点3だからデカすぎる。次の試合までずっと機嫌いいわこれ。'
      ],
      closings: [
        '今夜は祝杯あげるしかないな、次節もこの調子で頼む！',
        '選手たちゆっくり休んで、次の試合もまた最高の結果を届けてくれ！',
        'やっぱりこのクラブ応援してる瞬間が一番楽しいわ！',
        'この波に乗って目標の「{targetLabel}」まで突っ走ろう！',
        '週末までハイライト無限ループ確定だこれ。'
      ],
      tags: ['#最高の結果', '#ナイスゲーム', '#次も勝つ']
    },
    draw_react: {
      openings: [
        '{opp} 戦は {score} のドローかぁ、悪くないけどあと一歩で勝てそうだっただけに悔しいな。',
        'うーん {score} の引き分け！{opp} 相手に勝点1は拾ったけど、もう1点取れてればなぁ…。',
        '{comp} の {opp} 戦 {score} か。激戦だったし選手はよく走ったよ。',
        '試合終了 {score}。負けなかったのはポジティブだけど、ホームなら勝点3欲しかった気もする。',
        '{opp} 相手で {score} ドロー。内容見てもどっちに転んでもおかしくない試合だったな。'
      ],
      reasons: [
        'xG も {myXg} 対 {oppXg} で結構チャンス作れてただけに、最後の精度があと少し上がれば勝ち切れるはず。',
        'ポゼッション {myPoss}% 握れてた時間帯に決め切れてたら完璧だったけど、勝点{pts}で第{rank}位踏みとどまったのは大きい。',
        '{player} の動きは良かったし、過密日程の中で最低限の勝点1を持ち帰れたのは前向きに捉えよう。',
        '交代カードのタイミングとか細かな修正点はあるけど、ここから崩れない粘り強さはついてきた気がする。',
        '相手の {oppTactic} に苦しんだ場面もあったけど、最後まで集中切らさなかったのは成長の証かな。'
      ],
      closings: [
        '切り替えて次節こそ勝点3取りにいこう！',
        '負けなかったことを次に繋げて、週末は勝利が見たいね。',
        '選手たちお疲れさま、次の試合も全力で応援するぞ！',
        '第{rank}位から上を狙うなら次節が勝負になりそう。',
        '惜しい場面多かったし、次こそゴールラッシュ頼む！'
      ],
      tags: ['#次戦必勝', '#試合感想', '#勝点1']
    },
    loss_frustration: {
      openings: [
        '{opp} に {score} で敗戦は正直キツすぎる…。見ててため息しか出ないわ。',
        'いや {score} ってマジかよ…せっかく期待して観てたのに、この負け方は納得いかないぞ。',
        'ちょっと待ってくれ、{opp} 戦 {score} は厳しいって。どこまで勝点落とすつもりなんだ。',
        'また勝てなかったのか…。{score} の結果もだけど、ピッチ上の停滞感が心配になるレベル。',
        '{comp} で {opp} に {score} かよ。さすがにそろそろ危機感持って立て直してくれないと困る。'
      ],
      reasons: [
        'xG でも {myXg} 対 {oppXg} って完敗に近かったし、失点の入り方が軽すぎて見てられなかった。',
        'これで第{rank}位（勝点{pts}）に落ち込むなら、スタメンの顔ぶれも戦い方も根本から見直すべきタイミングじゃないか？',
        'ポゼッション {myPoss}% あったとしてもゴール前まで運べないなら意味ないし、切り替えの遅さがずっと直ってない。',
        '相手の {oppTactic} に完全にハメられてるのに修正が効いてないのが一番モヤモヤするんだよな…。',
        '連敗や停滞ムードが続くと選手たちの自信まで消えちゃうから、今のうちに流れを断ち切らないとヤバい。'
      ],
      closings: [
        '頼むから次の試合は気迫見せてくれよ、このままズルズル行くのだけは勘弁だ。',
        '批判したくはないけど、今日の出来はさすがに擁護しづらい…。次は頼むぞ本当に。',
        '練習から競争煽って、気持ち入ってる選手をピッチに出してほしいわ。',
        '悔しいけど見捨てるわけにはいかないし、次節の奮起を信じて待つしかないのか。',
        'ロッカールームでしっかり話し合って、別チームみたいな反応見せてくれ！'
      ],
      tags: ['#切り替え必須', '#厳しい現実', '#立て直し急務']
    },
    manager_criticism: {
      openings: [
        '正直、{manager} 監督の采配には疑問しか湧かなくなってきたぞ…。',
        'ちょっと {manager} 監督、最近の選手起用と交代策はさすがに納得いかないファン多いと思う。',
        '信頼度 {trust}% とか言われてるのも納得というか、{manager} 体制このまま続けて大丈夫なのか？',
        '戦術「{myTactic}」にこだわりすぎて、相手の対策に全然対応できてない気がするんだよな…。',
        '{formation} が機能してない時間帯にベンチが動かないの、見てて本当にフラストレーション溜まるわ。'
      ],
      reasons: [
        '目標「{targetLabel}」を達成したいなら、頑固に同じやり方続けてるだけじゃ厳しいと思うんだよな。',
        'フロントとの足並みも乱れてる噂あるし、ピッチ上の迷いが選手たちのプレーにそのまま出ちゃってるのが痛い。',
        'ベンチに調子良さそうな控えいるのに使わないのはなんでなんだろう、信頼度 {trust}% なのも現場の空気を物語ってるよな。',
        '負けが込んでる時にこそ柔軟なプランBを見せてほしいのに、毎試合同じ形でやられてたら相手も楽だよ。',
        '監督を擁護したい気持ちはあるけど、直近の試合内容と信頼度 {trust}% の現状がシビアに現実を突きつけてる。'
      ],
      closings: [
        '次の数試合で明確な改善見せないと、さすがにフロントも決断迫られるんじゃないか。',
        '批判を覆すような会心の采配を次の試合で見せてくれよ、頼むから！',
        '意地を張るんじゃなくて、勝てる現実的なサッカーにシフトしてほしいのが本音。',
        'チームがバラバラになる前に、監督には覚悟のある一手を見せてほしい。',
        'サポーターの我慢もそろそろ限界に近づいてるぞ…。'
      ],
      tags: ['#采配疑問', '#戦術見直し', '#勝負どころ']
    },
    manager_backing: {
      openings: [
        '{manager} 監督が来てからチームのサッカーが本当におもしろくなったよな！',
        '今の {club} を見てると、{manager} 監督のやりたいことがピッチで100%表現されてて最高だわ。',
        '{formation} での「{myTactic}」、観ててめちゃくちゃワクワクするし強い！',
        '{manager} 監督への信頼度がめちゃくちゃ高いのも納得。チームの統一感が段違いだよ。',
        '名将の予感しかしない。{manager} 監督の戦術落とし込みの速さと選手掌握術が凄すぎる。'
      ],
      reasons: [
        '現在第{rank}位（勝点{pts}）で目標「{targetLabel}」に向けて順調そのものだし、選手の良さを引き出す起用が絶妙。',
        '勝ってる時だけじゃなく試合中の微調整も的確だから、監督がベンチにいるだけで安心感がすごいんだよな。',
        '信頼度 {trust}% っていう数字以上に、選手たちが監督のために走り抜いてる姿が何よりの証拠だと思う。',
        '若手の抜擢とベテランの使いどころのバランスが良くて、チーム全体がポジティブに循環してるのがわかる。',
        'フロントと現場が同じ方向向けてるクラブはやっぱり強いし、このまま長期政権築いてほしいレベル。'
      ],
      closings: [
        '監督を信じてどこまでもついていくぞ！このままタイトルまで駆け上がろう！',
        '次節のゲームプランも楽しみすぎる、{manager} 監督ほんと頼りにしてます！',
        'このスタイルを突き詰めて、リーグ中の強豪を驚かせてやろうぜ！',
        'ずっと {club} の指揮官でいてくれと願うばかり。',
        '選手と監督の一体感が今の最強の武器だね。'
      ],
      tags: ['#監督最高', '#戦術浸透', '#一体感']
    },
    player_praise: {
      openings: [
        '最近の {player}、ちょっと手がつけられないレベルで無双してないか！？',
        '{player}（#{squadNo}）のパフォーマンスが別次元すぎて、ボール持つたびに期待感しかない！',
        'うちのエース {player}、今季ここまで {goals} ゴール {assists} アシストってえぐすぎるだろ！',
        '{player} がピッチにいるだけで安心感が違うんだよな。マジで今のチームの心臓だよ。',
        'いやー今日の {player} も神がかってたわ、この選手がうちのユニフォーム着てくれてる奇跡に感謝。'
      ],
      reasons: [
        '得点やアシストの数字（{goals}G {assists}A）だけじゃなくて、苦しい時間帯の守備や声掛けでもチーム引っ張ってくれてるのが最高。',
        '{pos} でこれだけ安定して高いクオリティ出せる選手、リーグ見渡してもそうそういないって！',
        'チームが現在第{rank}位で戦えてるのも、間違いなく {player} の決定力と献身のおかげが大きい。',
        '若い選手たちにとっても最高のロールモデルだし、big match ほど輝くメンタリティがカッコよすぎる。',
        '毎試合ハイライト級のプレー見せてくれるから、ユニフォーム買うファンが急増してるのも納得だわ。'
      ],
      closings: [
        '怪我だけは本当に気をつけて、このままシーズン最後まで走り切ってくれ！',
        '年間ベストイレブンとかMVP候補に名前挙がっても全然おかしくない活躍だよな！',
        'ずっとこのクラブの象徴として活躍し続けてほしい！',
        '次の試合でも {player} の魔法みたいなプレーが見られるのを楽しみにしてる！',
        '背番号 #{squadNo}、マジで誇りです！'
      ],
      tags: ['#神活躍', '#チームのエース', '#MOM級']
    },
    injury_worry: {
      openings: [
        '{player} が怪我で約 {injuryWeeks} 週間離脱ってマジかよ…痛すぎるって。',
        'うわー {player} の負傷情報見て血の気引いた…。復帰まで {injuryWeeks} 週間かかるのか。',
        'このタイミングで {player} 離脱は厳しすぎるよ。神様どうか早く治してくれ…。',
        '{injuryWeeks} 週間も {player} なしで戦わないといけないの？{pos} の代役どうするんだろう。',
        '{player} の怪我、軽いことを祈ってたけど {injuryWeeks} 週間かぁ…一番きつい時期に痛い離脱だ。'
      ],
      reasons: [
        'これまで {pos} の軸として替えが効かない働きをしてくれてただけに、戦力ダウンは避けられないよな。',
        'ただでさえ第{rank}位争いがシビアな時期なのに、主力抜けるのはダメージデカい。控えや若手に頑張ってもらうしかないか。',
        '過密日程で疲労溜まってたのもあるんだろうな…無理させて悪化するよりはしっかり治してほしいけど寂しい。',
        'これを機にこれまで出番少なかった選手が覚醒してくれたら、復帰後にさらに強いチームになれるはず！',
        'GMと監督が急遽ローテーション組むか市場で動くか、ここからの手腕が試される局面だよね。'
      ],
      closings: [
        'まずは焦らずしっかり治療に専念してほしい！万全の状態で戻ってくるの待ってるぞ！',
        'いない間の勝点は残ったメンバーで意地でも守り抜こう！',
        '一日も早い回復を心から祈ってます。待ってるからな {player}！',
        'こういう時こそ総力戦！チーム全員でピンチを乗り越えよう！',
        '復帰戦のピッチに立った時はスタジアム総立ちで迎えたい。'
      ],
      tags: ['#早期回復祈願', '#総力戦', '#怪我心配']
    },
    contract_worry: {
      openings: [
        'ちょっと待って、{player} の契約残り {contractYears} 年って本当！？早く延長交渉してくれフロント！',
        '{player} の契約が残り {contractYears} 年になってるの見てソワソワが止まらないんだが…。',
        'お願いだから {player} とは一刻も早く契約更新の発表を出してほしい！他クラブに狙われる前に！',
        '噂で {player}（契約残 {contractYears} 年）に他所が注目してるって見てヒヤヒヤしてる…。絶対引き留めてくれよ！',
        '今のうちに {player} へ新契約提示しないと、来オフ以降タダ同然で持っていかれるリスクあるぞこれ。'
      ],
      reasons: [
        'ピッチ上での貢献度見たら間違いなく手放しちゃいけない選手だし、多少条件上げてでも残す価値はあると思うんだよな。',
        '年齢的にもまだまだこれからピーク迎える {age} 歳なんだから、長期契約でクラブの顔として囲い込んでほしい！',
        '本人もクラブに愛着持ってくれてそうだし、{gmName} GMが誠意ある条件を出せばきっとサインしてくれるはず。',
        'せっかく育てて戦術に馴染んだ主力が契約切れで流出したら、それこそ数年単位で痛い損失になっちゃうよ。',
        '予算とか給与上限との兼ね合いがあるのはわかるけど、優先度トップで動いてほしい案件だわ。'
      ],
      closings: [
        '公式から「契約延長のお知らせ」が出るまで毎日SNS張り付くレベルで待ってます！',
        '絶対に手放すなよフロント！サポーターの願いは一つだけだ！',
        '次の良いニュースが {player} のサイン完了報告でありますように！',
        '{club} のユニフォームを着続ける姿をもっと長く見せてくれ！',
        '移籍噂が過熱する前にスパッと延長決めて安心させてほしい！'
      ],
      tags: ['#契約更新希望', '#残留祈願', '#絶対残って']
    },
    transfer_hype: {
      openings: [
        'TLに流れてきた {player} の移籍情報見てテンション爆上がりしてる！！',
        '{player}（{pos}・{age}歳）にうちが動いてるってマジ！？もし来たら激アツすぎるんだが！',
        '移籍系アカウントが {player} と {club} の名前挙げてて寝れなくなったわこれ！',
        '{player} の噂追っかけてハイライト動画見始めたサポ、俺だけじゃないはず！',
        'ターゲットリストに {player} が入ってるって聞いただけで、今ウィンドウへの期待値が一気に跳ね上がった！'
      ],
      reasons: [
        '今のチームでちょうど補強したい {pos} にピンズドだし、{manager} 監督のサッカーに絶対合うタイプでしょ！',
        '金額が {fee} 前後ってなると交渉は簡単じゃないかもだけど、本気で取りにいってくれるならフロント全力応援するわ！',
        '仮に実現したら目標の「{targetLabel}」どころかさらに上まで狙える戦力アップになるよねこれ。',
        'もちろん噂の段階だから冷静に見守るべきなんだけど、こういうワクワクする名前が挙がるだけでも楽しいんだよな！',
        '他クラブと競合する前に条件まとめて、ぜひ公式発表の瞬間を見せてほしいところ！'
      ],
      closings: [
        '続報まだか！？今夜はずっと更新ボタン連打して待ち構えてるぞ！',
        'どうか良い方向に交渉が進みますように！期待して待ってる！',
        'ユニフォームの背番号何番になるかとか気が早い妄想まで始めてしまったわ。',
        '強化部の交渉力に期待！素晴らしい補強を頼むぞ {gmName} GM！',
        '市場が閉まるまで一番楽しい時間がやってきたな！'
      ],
      tags: ['#移籍噂', '#補強期待', '#市場情報']
    },
    rival_win: {
      openings: [
        '{club} はやっぱり勝負強いな…。{opp} としては勝点取れる手応えもあっただけに悔しい敗戦だわ。',
        'うわー {club} 戦 {oppScoreLine} で負けかよ…。あと少しで食らいつけそうだったのに。',
        '{club} 相手に {oppScoreLine}。力負けというより要所の決定力で差をつけられた感じだな。',
        '悔しいけど今日の {club} は手強かった。うちも悪くはなかっただけに余計に歯がゆい。',
        '{oppScoreLine} かぁ…。{club} の圧に押し切られた時間帯が痛恨だったな。'
      ],
      reasons: [
        'チャンス自体は作れていただけに、最後の精度を磨いて次の直接対決では絶対にやり返したいところ。',
        '相手の攻撃陣のクオリティにやられた場面は反省点だけど、戦術面では通用してる部分もあったはずだ。',
        'アウェイ（またはホーム）の大一番で勝点を落としたのは痛いが、シーズンはまだ残ってるから切り替えるしかない。',
        'この悔しさをバネにして、次節からまた連勝街道に戻ってやろうぜ。',
        '選手たちは最後まで諦めずに走ってたし、次戦への修正に期待するよ。'
      ],
      closings: [
        '次の直接対決では必ずリベンジを果たす！前を向いて次節へ切り替えよう。',
        '悔しい敗戦だが下を向いてる暇はない。次節は絶対勝つぞ！',
        'サポーターも切り替えて次節の応援準備だ！',
        'この借りはホーム・アウェイの次戦で必ず返してやるからな！',
        '厳しい試合だったけど、この経験が終盤に活きるはず。'
      ],
      tags: ['#次戦リベンジ', '#試合感想', '#切り替え']
    },
    rival_draw: {
      openings: [
        '{club} 相手に {oppScoreLine} のドロー！お互いに譲らない熱い90分間だったな。',
        '{oppScoreLine} の引き分けか。{club} との試合で勝点1取れたのは悪くない結果じゃないか？',
        'いやー痺れる {oppScoreLine} だった！{club} 相手にあと一歩で勝点3まで見えてたんだけどな！',
        'フルタイム {oppScoreLine}。強敵 {club} に対して最後まで互角に渡り合えてたのは誇らしい。',
        '{club} 戦 {oppScoreLine} ドロー。内容見ても勝点分け合うのが妥当な激闘だったね。'
      ],
      reasons: [
        '終盤のチャンスが決まってれば勝ち切れた惜しさもあるけど、粘り強く守って勝点1を持ち帰れたのは収穫だ。',
        '相手の猛攻に耐えながらカウンターで脅威を与えられたし、チームとしての手応えは十分にあると思う。',
        '勝点3に手が届きかけただけに少し悔しいけど、今後の上位争いを見据えても価値ある1ポイントだよ。',
        'うちの長所も短所もハッキリ出た試合だったから、次節に向けていい材料が揃った感じ。',
        '選手全員がハードワークして引き分けたんだ、素直に拍手を送りたい。'
      ],
      closings: [
        'この勝点1を無駄にしないためにも、次の試合でしっかり勝利を掴もう！',
        'ナイスファイト！次節の爆発に期待してるぞ！',
        'お互いに良い試合だった。また次の対戦が楽しみだ。',
        'ここからさらに勝点を積み上げて上位へ食い込もう！',
        '選手たちお疲れさま、次戦も全力応援でいくぞ！'
      ],
      tags: ['#勝点1', '#激闘', '#次節勝利']
    },
    rival_loss: {
      openings: [
        'きたあああ！{club} に {oppScoreLine} で勝利！最高の週末になっちまった！！',
        '{club} を {oppScoreLine} で撃破！内容でもしっかり上回れて痛快すぎる勝利だわ！',
        'っしゃあ！{club} 相手の勝点3はデカすぎる！スコア {oppScoreLine} 最高！！',
        'マジかよ {club} に {oppScoreLine} で勝ったぞおおお！これだから応援はやめられない！',
        '文句なしの {oppScoreLine}！格上相手の {club} 戦をチーム一丸で勝ち切ったのはアツすぎる！'
      ],
      reasons: [
        '戦術がドンピシャでハマって相手の良さを完全に消せてたし、ゴール決まった瞬間は叫びまくったわ！',
        'アウェイでもホームでも臆せず真っ向勝負挑んで結果出した選手たちが誇らしすぎる。',
        'この勢いがあればどこのクラブと当たっても怖くないぞ！まさに会心のゲームだった！',
        '守備の集中力も攻撃の鋭さも今季ベスト級の出来だったし、このまま波に乗っていける予感しかない。',
        '今日の勝利はクラブにとっても大きな自信になるはず。全員にMOMあげたい気分だ！'
      ],
      closings: [
        '今夜は最高のお酒が飲めそうだ！次の試合もこの勢いで突っ走ろう！',
        '選手も監督も本当にありがとう！最高の週末をくれたな！',
        'この勝利で順位表も一気に面白くなってきたぞ！次節も頼む！',
        '歓喜の夜だ！サポーター全員で思い切り祝おうぜ！',
        'これぞフットボールの醍醐味！次も絶対に勝つぞ！'
      ],
      tags: ['#金星', '#最高の週末', '#勝利']
    },
    oshi_praise: {
      openings: [
        '{player} の活躍が誇らしすぎて涙出そう…今日も最高にかっこよかった！！',
        '推しの {player} がやってくれたあああ！ピッチ上で誰よりも輝いてたよ！',
        '{player} が決めた（活躍した）瞬間、言葉にならなかった。本当に応援してきてよかった！',
        '今日の {player}、ファンなら全員惚れ直すレベルの完璧なプレーだったでしょ！',
        'また {player} の新しい伝説が増えたね！見るたびに好きが増していくわ！'
      ],
      reasons: [
        '苦しい場面でも常に前を向いて走り切る姿勢と、ここ一番での決定力は本当に自慢の推しだよ。',
        'プレーの一つひとつに魂がこもってて、スタジアムの空気を一瞬で変える力があるよね。',
        '日々の努力がこうしてピッチ上の結果に繋がっていくのを見守れるのがサポーターとして一番の幸せ。',
        'チームのみんなと笑顔で喜び合う姿が見られただけで、今週ずっと頑張れる気がする！',
        '怪我なくずっとピッチに立ち続けて、もっともっと高い場所へ駆け上がっていってほしい。'
      ],
      closings: [
        'これからもずっと全力で応援します！次の試合での活躍も待ちきれない！',
        '本当にお疲れさま！美味しいもの食べてゆっくり休んでね！',
        '背番号を背負う姿が世界一かっこいいです！次も期待してます！',
        '最高の瞬間をありがとう、次の試合もピッチで輝く姿を楽しみにしてます！',
        '推しが活躍する週末ほど幸せなものはないね！'
      ],
      tags: ['#推し選手', '#最高', '#全力応援']
    },
    ob_commentary: {
      openings: [
        'かつて自分がプレーしていた時代を思い出すような、非常に熱量のあるチームになってきたな。',
        'OBとして今の {club} の戦いぶりを見ているが、ピッチ上の規律と誇りがしっかり伝わってくる。',
        '長いシーズンには良い時も苦しい時もあるが、今の {club} にはそれを乗り越えるだけの土台がある。',
        'スタジアムの熱気と選手たちの眼差しを見れば、このクラブが正しい方向へ進んでいることがよくわかる。',
        '現役時代を知る人間から見ても、今日の試合はクラブの伝統に恥じない見事な戦いだったと感じる。'
      ],
      reasons: [
        'どんな戦術を採用しようとも、球際の激しさと仲間を助けるハードワークという基本が徹底されているチームは強い。',
        '結果が出た日も悔しい思いをした日も、ロッカールームで全員が同じ方向を向いて修正できるかどうかが鍵を握る。',
        '若い才能と経験豊富なベテランが互いに刺激し合っている姿は、クラブにとって何よりの財産だ。',
        'プレッシャーのかかる順位争いの中で、サポーターの声援を力に変えられるメンタリティが育ちつつある。',
        '細かな戦術の噛み合わせ以上に、最後まで走り抜く姿勢こそがタイトルを争うクラブの条件だと言えるだろう。'
      ],
      closings: [
        '一人のクラブOBとして、選手と指導陣のさらなる飛躍を心から願っている。',
        '次の試合でもクラブの誇りを胸に、ピッチ上で全力を尽くしてほしい。',
        'サポーターの変わらぬ後押しがあれば、このチームはもっと強くなれるはずだ。',
        '歴史は今を戦う選手たちが作るもの。次節の躍動にも大いに期待したい。',
        '誇り高きこのユニフォームにふさわしい戦いをこれからも見せてくれ。'
      ],
      tags: ['#OB視点', '#クラブの誇り', '#伝統']
    }
  }
};





