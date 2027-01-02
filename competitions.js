/**
 * competitions.js - フェーズ4: 五大リーグ120クラブ・2部昇降格・国内2大カップ・欧州3大カップ（全36チーム新スイス方式リーグフェーズ）
 */

// ==========================================
// 1. 五大リーグ・合計120クラブのデータ定義
// ==========================================

// イングランド2部（チャンピオンシップ）：2026-27シーズン24クラブ
const CHAMPIONSHIP_CLUBS_DEFINITIONS = [
  { id: 'c01', name: 'イーストロンドン C', shortName: 'ELC', city: 'ロンドン', country: 'ENG', primaryColor: '#7A263A', secondaryColor: '#1BB1E7', pattern: 'chevron', shape: 'shield', basePower: 74 },
  { id: 'c02', name: 'ウルヴァーハンプトン G', shortName: 'WLG', city: 'ウルヴァーハンプトン', country: 'ENG', primaryColor: '#FDB913', secondaryColor: '#1E1B18', pattern: 'sash-diagonal', shape: 'hexagon', basePower: 74 },
  { id: 'c03', name: 'バーンリー C', shortName: 'BNC', city: 'バーンリー', country: 'ENG', primaryColor: '#6C1D45', secondaryColor: '#99D6EA', pattern: 'stripes-vertical', shape: 'circle', basePower: 73 },
  { id: 'c04', name: 'サウサンプトン R', shortName: 'SHR', city: 'サウサンプトン', country: 'ENG', primaryColor: '#D71920', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'crown-shield', basePower: 73 },
  { id: 'c05', name: 'シェフィールド B', shortName: 'SHB', city: 'シェフィールド', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 73 },
  { id: 'c06', name: 'ミドルズブラ R', shortName: 'MBR', city: 'ミドルズブラ', country: 'ENG', primaryColor: '#E03A3E', secondaryColor: '#FFFFFF', pattern: 'chevron-down', shape: 'shield', basePower: 72 },
  { id: 'c07', name: 'サンドウェル B', shortName: 'SWB', city: 'ウェスト・ブロムウィッチ', country: 'ENG', primaryColor: '#122F67', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 72 },
  { id: 'c08', name: 'ノリッジ Y', shortName: 'NRY', city: 'ノリッジ', country: 'ENG', primaryColor: '#FFF200', secondaryColor: '#00A651', pattern: 'sash-diagonal', shape: 'shield', basePower: 71 },
  { id: 'c09', name: 'ワトフォード Y', shortName: 'WTY', city: 'ワトフォード', country: 'ENG', primaryColor: '#FBEE23', secondaryColor: '#ED2127', pattern: 'stripes-horizontal', shape: 'diamond', basePower: 71 },
  { id: 'c10', name: 'プレストン W', shortName: 'PNW', city: 'プレストン', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#002B49', pattern: 'quarters', shape: 'shield', basePower: 69 },
  { id: 'c11', name: 'ブリストル R', shortName: 'BRR', city: 'ブリストル', country: 'ENG', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'circle', basePower: 70 },
  { id: 'c12', name: 'ストーク R', shortName: 'STR', city: 'ストーク・オン・トレント', country: 'ENG', primaryColor: '#E03A3E', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 69 },
  { id: 'c13', name: 'スウォンジー W', shortName: 'SWW', city: 'スウォンジー', country: 'ENG', primaryColor: '#121212', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 69 },
  { id: 'c14', name: 'カーディフ B', shortName: 'CDB', city: 'カーディフ', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'circle', basePower: 68 },
  { id: 'c15', name: 'ドックランズ N', shortName: 'DLN', city: 'ロンドン', country: 'ENG', primaryColor: '#002244', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 69 },
  { id: 'c16', name: 'ブラックバーン B', shortName: 'BBB', city: 'ブラックバーン', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 68 },
  { id: 'c17', name: 'ハマースミス B', shortName: 'HMB', city: 'ロンドン', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'diamond', basePower: 68 },
  { id: 'c18', name: 'バーミンガム B', shortName: 'BMB', city: 'バーミンガム', country: 'ENG', primaryColor: '#0000FF', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 69 },
  { id: 'c19', name: 'ダービー W', shortName: 'DBW', city: 'ダービー', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 68 },
  { id: 'c20', name: 'ポーツマス B', shortName: 'PMB', city: 'ポーツマス', country: 'ENG', primaryColor: '#001489', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 68 },
  { id: 'c21', name: 'レクサム R', shortName: 'WXR', city: 'レクサム', country: 'ENG', primaryColor: '#E20613', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 68 },
  { id: 'c22', name: 'グリニッジ R', shortName: 'GNR', city: 'ロンドン', country: 'ENG', primaryColor: '#D4001F', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'circle', basePower: 67 },
  { id: 'c23', name: 'ボルトン W', shortName: 'BTW', city: 'ボルトン', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#002B49', pattern: 'stripes-vertical', shape: 'shield', basePower: 67 },
  { id: 'c24', name: 'リンカーン R', shortName: 'LCR', city: 'リンカーン', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 66 }
];

// イングランド3部（サードディビジョン）：24クラブ
const LEAGUE_ONE_CLUBS_DEFINITIONS = [
  { id: 'l1_01', name: 'ピーターバラ B', shortName: 'PBB', city: 'ピーターバラ', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 65 },
  { id: 'l1_02', name: 'バーンズリー R', shortName: 'BNR', city: 'バーンズリー', country: 'ENG', primaryColor: '#D9141C', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 65 },
  { id: 'l1_03', name: 'ブラックプール O', shortName: 'BPO', city: 'ブラックプール', country: 'ENG', primaryColor: '#F37021', secondaryColor: '#FFFFFF', pattern: 'solid', shape: 'circle', basePower: 64 },
  { id: 'l1_04', name: 'レディング B', shortName: 'RDB', city: 'レディング', country: 'ENG', primaryColor: '#004494', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 64 },
  { id: 'l1_05', name: 'ハダースフィールド B', shortName: 'HDB', city: 'ハダースフィールド', country: 'ENG', primaryColor: '#0072CE', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 64 },
  { id: 'l1_06', name: 'ウィガン B', shortName: 'WGB', city: 'ウィガン', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'circle', basePower: 63 },
  { id: 'l1_07', name: 'ウィコム B', shortName: 'WCB', city: 'ハイ・ウィコム', country: 'ENG', primaryColor: '#002B49', secondaryColor: '#6BA4D9', pattern: 'quarters', shape: 'shield', basePower: 63 },
  { id: 'l1_08', name: 'ウォルサム R', shortName: 'WTR', city: 'ロンドン', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 62 },
  { id: 'l1_09', name: 'エクセター R', shortName: 'EXR', city: 'エクセター', country: 'ENG', primaryColor: '#D4001F', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 62 },
  { id: 'l1_10', name: 'ロザラム R', shortName: 'RHR', city: 'ロザラム', country: 'ENG', primaryColor: '#E20613', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 62 },
  { id: 'l1_11', name: 'ストックポート B', shortName: 'SPB', city: 'ストックポート', country: 'ENG', primaryColor: '#004B93', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 62 },
  { id: 'l1_12', name: 'マンスフィールド Y', shortName: 'MFY', city: 'マンスフィールド', country: 'ENG', primaryColor: '#FFD100', secondaryColor: '#003399', pattern: 'halves-vertical', shape: 'shield', basePower: 61 },
  { id: 'l1_13', name: 'シュルーズベリー B', shortName: 'SRB', city: 'シュルーズベリー', country: 'ENG', primaryColor: '#004494', secondaryColor: '#FFD100', pattern: 'stripes-vertical', shape: 'shield', basePower: 61 },
  { id: 'l1_14', name: 'バートン Y', shortName: 'BTY', city: 'バートン', country: 'ENG', primaryColor: '#FDE100', secondaryColor: '#111111', pattern: 'chevron', shape: 'circle', basePower: 60 },
  { id: 'l1_15', name: 'エイヴォン B', shortName: 'AVB', city: 'ブリストル', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'quarters', shape: 'shield', basePower: 61 },
  { id: 'l1_16', name: 'ケンブリッジ Y', shortName: 'CMY', city: 'ケンブリッジ', country: 'ENG', primaryColor: '#F5A623', secondaryColor: '#111111', pattern: 'halves-vertical', shape: 'shield', basePower: 60 },
  { id: 'l1_17', name: 'ノーサンプトン M', shortName: 'NHM', city: 'ノーサンプトン', country: 'ENG', primaryColor: '#7A1C32', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 60 },
  { id: 'l1_18', name: 'クローリー R', shortName: 'CRR', city: 'クローリー', country: 'ENG', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'circle', basePower: 59 },
  { id: 'l1_19', name: 'スティーヴニッジ R', shortName: 'SVR', city: 'スティーヴニッジ', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 60 },
  { id: 'l1_20', name: 'カーライル B', shortName: 'CLB', city: 'カーライル', country: 'ENG', primaryColor: '#0057B8', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 59 },
  { id: 'l1_21', name: 'ポッタリーズ W', shortName: 'PTW', city: 'ストーク・オン・トレント', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 59 },
  { id: 'l1_22', name: 'チェルトナム R', shortName: 'CHR', city: 'チェルトナム', country: 'ENG', primaryColor: '#D61E2A', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 58 },
  { id: 'l1_23', name: 'フリートウッド R', shortName: 'FWR', city: 'フリートウッド', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'circle', basePower: 58 },
  { id: 'l1_24', name: 'ドンカスター R', shortName: 'DCR', city: 'ドンカスター', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 58 }
];

// イングランド4部（フォースディビジョン）：24クラブ
const LEAGUE_TWO_CLUBS_DEFINITIONS = [
  { id: 'l2_01', name: 'ブラッドフォード M', shortName: 'BFM', city: 'ブラッドフォード', country: 'ENG', primaryColor: '#7A1C32', secondaryColor: '#F39C12', pattern: 'stripes-vertical', shape: 'shield', basePower: 57 },
  { id: 'l2_02', name: 'ミルトンキーンズ W', shortName: 'MKW', city: 'ミルトン・キーンズ', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'sash-diagonal', shape: 'shield', basePower: 57 },
  { id: 'l2_03', name: 'ウォルソール R', shortName: 'WSR', city: 'ウォルソール', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 56 },
  { id: 'l2_04', name: 'マートン B', shortName: 'MTB', city: 'ロンドン', country: 'ENG', primaryColor: '#003399', secondaryColor: '#FFD100', pattern: 'halves-vertical', shape: 'circle', basePower: 56 },
  { id: 'l2_05', name: 'トレント K', shortName: 'TRK', city: 'ノッティンガム', country: 'ENG', primaryColor: '#111111', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 56 },
  { id: 'l2_06', name: 'チェスターフィールド B', shortName: 'CFB', city: 'チェスターフィールド', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 55 },
  { id: 'l2_07', name: 'クルー R', shortName: 'CWR', city: 'クルー', country: 'ENG', primaryColor: '#D61E2A', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 55 },
  { id: 'l2_08', name: 'ジリンガム B', shortName: 'GLB', city: 'ジリンガム', country: 'ENG', primaryColor: '#004B93', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'l2_09', name: 'スウィンドン R', shortName: 'SWR', city: 'スウィンドン', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'diamond', shape: 'circle', basePower: 54 },
  { id: 'l2_10', name: 'コルチェスター B', shortName: 'CCB', city: 'コルチェスター', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'l2_11', name: 'グリムズビー K', shortName: 'GMK', city: 'グリムズビー', country: 'ENG', primaryColor: '#111111', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 53 },
  { id: 'l2_12', name: 'サルフォード R', shortName: 'SFR', city: 'サルフォード', country: 'ENG', primaryColor: '#DA291C', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'hexagon', basePower: 54 },
  { id: 'l2_13', name: 'バロー B', shortName: 'BRW', city: 'バロー', country: 'ENG', primaryColor: '#004494', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 53 },
  { id: 'l2_14', name: 'バーケンヘッド W', shortName: 'BHW', city: 'バーケンヘッド', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#004B93', pattern: 'sash-diagonal', shape: 'shield', basePower: 53 },
  { id: 'l2_15', name: 'ハローゲート Y', shortName: 'HGY', city: 'ハロゲート', country: 'ENG', primaryColor: '#FFD100', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 52 },
  { id: 'l2_16', name: 'アクリントン R', shortName: 'ACR', city: 'アクリントン', country: 'ENG', primaryColor: '#D4001F', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 52 },
  { id: 'l2_17', name: 'ニューポート Y', shortName: 'NPY', city: 'ニューポート', country: 'ENG', primaryColor: '#F5A623', secondaryColor: '#111111', pattern: 'quarters', shape: 'shield', basePower: 52 },
  { id: 'l2_18', name: 'モアカム R', shortName: 'MCR', city: 'モアカム', country: 'ENG', primaryColor: '#E30613', secondaryColor: '#111111', pattern: 'halves-vertical', shape: 'circle', basePower: 51 },
  { id: 'l2_19', name: 'ブロムリー W', shortName: 'BLW', city: 'ロンドン', country: 'ENG', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 52 },
  { id: 'l2_20', name: 'バーネット O', shortName: 'BNO', city: 'ロンドン', country: 'ENG', primaryColor: '#F37021', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'circle', basePower: 51 },
  { id: 'l2_21', name: 'オールダム B', shortName: 'ODB', city: 'オールダム', country: 'ENG', primaryColor: '#0053A0', secondaryColor: '#F37021', pattern: 'stripes-vertical', shape: 'shield', basePower: 51 },
  { id: 'l2_22', name: 'ロッチデール B', shortName: 'RCB', city: 'ロッチデール', country: 'ENG', primaryColor: '#004494', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 50 },
  { id: 'l2_23', name: 'サットン Y', shortName: 'STY', city: 'ロンドン', country: 'ENG', primaryColor: '#FFD100', secondaryColor: '#7A4B2A', pattern: 'halves-vertical', shape: 'shield', basePower: 50 },
  { id: 'l2_24', name: 'ネイルズワース G', shortName: 'NWG', city: 'ネイルズワース', country: 'ENG', primaryColor: '#00A651', secondaryColor: '#111111', pattern: 'stripes-horizontal', shape: 'shield', basePower: 50 }
];

// スペイン（ラ・リーガ相当）：20クラブ
const SPAIN_CLUBS_DEFINITIONS = [
  { id: 'es01', name: 'マドリード W', shortName: 'MDW', city: 'マドリード', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#41748D', pattern: 'sash-diagonal', shape: 'shield', basePower: 78 },
  { id: 'es02', name: 'バルセロナ G', shortName: 'BCG', city: 'バルセロナ', country: 'ESP', primaryColor: '#A50044', secondaryColor: '#004D98', pattern: 'stripes-vertical', shape: 'shield', basePower: 77 },
  { id: 'es03', name: 'カスティーリャ R', shortName: 'CSR', city: 'マドリード', country: 'ESP', primaryColor: '#CB3524', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 74 },
  { id: 'es04', name: 'サンセバスティアン B', shortName: 'SSB', city: 'サン・セバスティアン', country: 'ESP', primaryColor: '#0047AB', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 71 },
  { id: 'es05', name: 'セビージャ W', shortName: 'SVW', city: 'セビージャ', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#D4001F', pattern: 'split-vertical', shape: 'shield', basePower: 70 },
  { id: 'es06', name: 'ビジャレアル Y', shortName: 'VLY', city: 'ビジャレアル', country: 'ESP', primaryColor: '#F3B200', secondaryColor: '#003366', pattern: 'circle-center', shape: 'shield', basePower: 70 },
  { id: 'es07', name: 'ビルバオ R', shortName: 'BLR', city: 'ビルバオ', country: 'ESP', primaryColor: '#ED1C24', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 69 },
  { id: 'es08', name: 'アンダルシア G', shortName: 'ANG', city: 'セビージャ', country: 'ESP', primaryColor: '#0BB364', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 68 },
  { id: 'es09', name: 'バレンシア O', shortName: 'VLO', city: 'バレンシア', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#EE7402', pattern: 'halves-vertical', shape: 'circle', basePower: 68 },
  { id: 'es10', name: 'ジローナ R', shortName: 'GRR', city: 'ジローナ', country: 'ESP', primaryColor: '#D31411', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'circle', basePower: 67 },
  { id: 'es11', name: 'ビーゴ S', shortName: 'VGS', city: 'ビーゴ', country: 'ESP', primaryColor: '#8AC3EE', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 65 },
  { id: 'es12', name: 'マジョルカ R', shortName: 'MLR', city: 'パルマ', country: 'ESP', primaryColor: '#E20613', secondaryColor: '#000000', pattern: 'split-vertical', shape: 'shield', basePower: 64 },
  { id: 'es13', name: 'パンプローナ R', shortName: 'PPR', city: 'パンプローナ', country: 'ESP', primaryColor: '#0A1C2A', secondaryColor: '#C4122D', pattern: 'halves-vertical', shape: 'shield', basePower: 64 },
  { id: 'es14', name: 'ヘタフェ B', shortName: 'GTB', city: 'ヘタフェ', country: 'ESP', primaryColor: '#00539F', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 63 },
  { id: 'es15', name: 'ラスパルマス Y', shortName: 'LPY', city: 'ラス・パルマス', country: 'ESP', primaryColor: '#FEE000', secondaryColor: '#004B9B', pattern: 'halves-horizontal', shape: 'circle', basePower: 63 },
  { id: 'es16', name: 'バジェカス R', shortName: 'VJR', city: 'マドリード', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#E20613', pattern: 'sash-diagonal', shape: 'shield', basePower: 62 },
  { id: 'es17', name: 'ビトリア B', shortName: 'VTB', city: 'ビトリア', country: 'ESP', primaryColor: '#00539F', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 61 },
  { id: 'es18', name: 'カタルーニャ B', shortName: 'CTB', city: 'バルセロナ', country: 'ESP', primaryColor: '#0072CE', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'circle', basePower: 62 },
  { id: 'es19', name: 'バジャドリード V', shortName: 'VLV', city: 'バリャドリード', country: 'ESP', primaryColor: '#53284F', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 60 },
  { id: 'es20', name: 'レガネス B', shortName: 'LGB', city: 'レガネス', country: 'ESP', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 59 }
];


// イタリア（セリエA相当）：20クラブ
const ITALY_CLUBS_DEFINITIONS = [
  { id: 'it01', name: 'ロンバルディア B', shortName: 'LMB', city: 'ミラノ', country: 'ITA', primaryColor: '#0066B2', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'circle', basePower: 76 },
  { id: 'it02', name: 'ミラノ R', shortName: 'MLR', city: 'ミラノ', country: 'ITA', primaryColor: '#FB090B', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'shield', basePower: 75 },
  { id: 'it03', name: 'ピエモンテ W', shortName: 'PMW', city: 'トリノ', country: 'ITA', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 74 },
  { id: 'it04', name: 'ナポリ B', shortName: 'NPB', city: 'ナポリ', country: 'ITA', primaryColor: '#008FD7', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 74 },
  { id: 'it05', name: 'ベルガモ B', shortName: 'BGB', city: 'ベルガモ', country: 'ITA', primaryColor: '#1E71B8', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'shield', basePower: 72 },
  { id: 'it06', name: 'ローマ R', shortName: 'RMR', city: 'ローマ', country: 'ITA', primaryColor: '#8E1F2F', secondaryColor: '#F0BC42', pattern: 'halves-vertical', shape: 'shield', basePower: 71 },
  { id: 'it07', name: 'テヴェレ S', shortName: 'TVS', city: 'ローマ', country: 'ITA', primaryColor: '#87D8F7', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 70 },
  { id: 'it08', name: 'フィレンツェ V', shortName: 'FLV', city: 'フィレンツェ', country: 'ITA', primaryColor: '#4F2382', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'diamond', basePower: 69 },
  { id: 'it09', name: 'ボローニャ R', shortName: 'BLG', city: 'ボローニャ', country: 'ITA', primaryColor: '#1B2C4B', secondaryColor: '#9C1B2C', pattern: 'stripes-vertical', shape: 'shield', basePower: 69 },
  { id: 'it10', name: 'トリノ G', shortName: 'TRG', city: 'トリノ', country: 'ITA', primaryColor: '#7A1C20', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 66 },
  { id: 'it11', name: 'ジェノア R', shortName: 'GNR', city: 'ジェノヴァ', country: 'ITA', primaryColor: '#8A1538', secondaryColor: '#002B49', pattern: 'halves-vertical', shape: 'shield', basePower: 65 },
  { id: 'it12', name: 'モンツァ R', shortName: 'MZR', city: 'モンツァ', country: 'ITA', primaryColor: '#E20613', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'circle', basePower: 64 },
  { id: 'it13', name: 'ウディーネ K', shortName: 'UDK', city: 'ウーディネ', country: 'ITA', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 64 },
  { id: 'it14', name: 'カリアリ B', shortName: 'CGB', city: 'カリャリ', country: 'ITA', primaryColor: '#002B49', secondaryColor: '#C4122D', pattern: 'halves-vertical', shape: 'shield', basePower: 63 },
  { id: 'it15', name: 'ヴェローナ Y', shortName: 'VRY', city: 'ヴェローナ', country: 'ITA', primaryColor: '#002B49', secondaryColor: '#FFD700', pattern: 'split-vertical', shape: 'shield', basePower: 63 },
  { id: 'it16', name: 'パルマ W', shortName: 'PRW', city: 'パルマ', country: 'ITA', primaryColor: '#FFFFFF', secondaryColor: '#002B49', pattern: 'halves-horizontal', shape: 'shield', basePower: 63 },
  { id: 'it17', name: 'コモ B', shortName: 'CMB', city: 'コモ', country: 'ITA', primaryColor: '#0038A8', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 62 },
  { id: 'it18', name: 'レッチェ Y', shortName: 'LCY', city: 'レッチェ', country: 'ITA', primaryColor: '#E20613', secondaryColor: '#FEE000', pattern: 'stripes-vertical', shape: 'shield', basePower: 61 },
  { id: 'it19', name: 'エンポリ B', shortName: 'EMB', city: 'エンポリ', country: 'ITA', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'circle', basePower: 60 },
  { id: 'it20', name: 'ヴェネツィア O', shortName: 'VNO', city: 'ヴェネツィア', country: 'ITA', primaryColor: '#000000', secondaryColor: '#FF6600', pattern: 'stripes-horizontal', shape: 'shield', basePower: 60 }
];

// ドイツ（ブンデスリーガ相当）：18クラブ
const GERMANY_CLUBS_DEFINITIONS = [
  { id: 'de01', name: 'ミュンヘン R', shortName: 'MCR', city: 'ミュンヘン', country: 'GER', primaryColor: '#DC052D', secondaryColor: '#0066B2', pattern: 'quarters', shape: 'circle', basePower: 78 },
  { id: 'de02', name: 'レバークーゼン R', shortName: 'LVR', city: 'レバークーゼン', country: 'GER', primaryColor: '#E32221', secondaryColor: '#121212', pattern: 'sash-diagonal', shape: 'shield', basePower: 75 },
  { id: 'de03', name: 'ドルトムント Y', shortName: 'DMY', city: 'ドルトムント', country: 'GER', primaryColor: '#FDE100', secondaryColor: '#121212', pattern: 'stripes-vertical', shape: 'circle', basePower: 74 },
  { id: 'de04', name: 'ライプツィヒ R', shortName: 'LPR', city: 'ライプツィヒ', country: 'GER', primaryColor: '#ED1B24', secondaryColor: '#002B49', pattern: 'chevron-down', shape: 'shield', basePower: 73 },
  { id: 'de05', name: 'シュトゥットガルト W', shortName: 'STW', city: 'シュトゥットガルト', country: 'GER', primaryColor: '#FFFFFF', secondaryColor: '#E32219', pattern: 'stripes-horizontal', shape: 'shield', basePower: 71 },
  { id: 'de06', name: 'フランクフルト K', shortName: 'FRK', city: 'フランクフルト', country: 'GER', primaryColor: '#E1000F', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'circle', basePower: 70 },
  { id: 'de07', name: 'ヴォルフスブルク G', shortName: 'WFG', city: 'ヴォルフスブルク', country: 'GER', primaryColor: '#65B32E', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 68 },
  { id: 'de08', name: 'フライブルク R', shortName: 'FBR', city: 'フライブルク', country: 'GER', primaryColor: '#000000', secondaryColor: '#E2001A', pattern: 'halves-vertical', shape: 'shield', basePower: 68 },
  { id: 'de09', name: 'ホッフェンハイム B', shortName: 'HFB', city: 'ジンスハイム', country: 'GER', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 67 },
  { id: 'de10', name: 'ブレーメン G', shortName: 'BMG', city: 'ブレーメン', country: 'GER', primaryColor: '#1C7C44', secondaryColor: '#FFFFFF', pattern: 'diamond', shape: 'diamond', basePower: 66 },
  { id: 'de11', name: 'グラートバッハ G', shortName: 'GBG', city: 'メンヒェングラートバッハ', country: 'GER', primaryColor: '#000000', secondaryColor: '#009F4D', pattern: 'split-vertical', shape: 'diamond', basePower: 66 },
  { id: 'de12', name: 'オストベルリン R', shortName: 'OBR', city: 'ベルリン', country: 'GER', primaryColor: '#DC052D', secondaryColor: '#FFD700', pattern: 'stripes-vertical', shape: 'shield', basePower: 65 },
  { id: 'de13', name: 'アウクスブルク R', shortName: 'AGR', city: 'アウクスブルク', country: 'GER', primaryColor: '#800000', secondaryColor: '#008000', pattern: 'halves-vertical', shape: 'circle', basePower: 64 },
  { id: 'de14', name: 'マインツ R', shortName: 'MZR', city: 'マインツ', country: 'GER', primaryColor: '#DC052D', secondaryColor: '#FFFFFF', pattern: 'quarters', shape: 'shield', basePower: 64 },
  { id: 'de15', name: 'ハイデンハイム B', shortName: 'HDB', city: 'ハイデンハイム', country: 'GER', primaryColor: '#002B49', secondaryColor: '#DC052D', pattern: 'halves-horizontal', shape: 'shield', basePower: 63 },
  { id: 'de16', name: 'エルベ K', shortName: 'ELK', city: 'ハンブルク', country: 'GER', primaryColor: '#5C381E', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 62 },
  { id: 'de17', name: 'キール B', shortName: 'KLB', city: 'キール', country: 'GER', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 60 },
  { id: 'de18', name: 'ボーフム B', shortName: 'BCB', city: 'ボーフム', country: 'GER', primaryColor: '#005CA9', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'circle', basePower: 60 }
];

// フランス（リーグ・アン相当）：18クラブ
const FRANCE_CLUBS_DEFINITIONS = [
  { id: 'fr01', name: 'パリ B', shortName: 'PRB', city: 'パリ', country: 'FRA', primaryColor: '#002B49', secondaryColor: '#DA291C', pattern: 'stripes-vertical', shape: 'circle', basePower: 77 },
  { id: 'fr02', name: 'モナコ R', shortName: 'MNR', city: 'モナコ', country: 'FRA', primaryColor: '#E2001A', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 72 },
  { id: 'fr03', name: 'マルセイユ S', shortName: 'MRS', city: 'マルセイユ', country: 'FRA', primaryColor: '#00A3E0', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 72 },
  { id: 'fr04', name: 'リール R', shortName: 'LLR', city: 'リール', country: 'FRA', primaryColor: '#E01E2E', secondaryColor: '#1D253C', pattern: 'chevron-down', shape: 'shield', basePower: 70 },
  { id: 'fr05', name: 'リヨン W', shortName: 'LYW', city: 'リヨン', country: 'FRA', primaryColor: '#FFFFFF', secondaryColor: '#17366E', pattern: 'split-vertical', shape: 'shield', basePower: 70 },
  { id: 'fr06', name: 'レンヌ R', shortName: 'RNR', city: 'レンヌ', country: 'FRA', primaryColor: '#E30613', secondaryColor: '#000000', pattern: 'halves-vertical', shape: 'circle', basePower: 69 },
  { id: 'fr07', name: 'ランス G', shortName: 'LNG', city: 'ランス', country: 'FRA', primaryColor: '#E20613', secondaryColor: '#FFCC00', pattern: 'stripes-vertical', shape: 'shield', basePower: 69 },
  { id: 'fr08', name: 'ニース R', shortName: 'NCR', city: 'ニース', country: 'FRA', primaryColor: '#DA291C', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'shield', basePower: 68 },
  { id: 'fr09', name: 'ブレスト R', shortName: 'BSR', city: 'ブレスト', country: 'FRA', primaryColor: '#E20613', secondaryColor: '#FFFFFF', pattern: 'halves-horizontal', shape: 'circle', basePower: 68 },
  { id: 'fr10', name: 'シャンパーニュ R', shortName: 'CHR', city: 'ランス', country: 'FRA', primaryColor: '#D50032', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 67 },
  { id: 'fr11', name: 'ストラスブール B', shortName: 'STB', city: 'ストラスブール', country: 'FRA', primaryColor: '#00539F', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 66 },
  { id: 'fr12', name: 'トゥールーズ V', shortName: 'TLV', city: 'トゥールーズ', country: 'FRA', primaryColor: '#53284F', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'diamond', basePower: 66 },
  { id: 'fr13', name: 'モンペリエ O', shortName: 'MPO', city: 'モンペリエ', country: 'FRA', primaryColor: '#F37021', secondaryColor: '#002B49', pattern: 'quarters', shape: 'shield', basePower: 65 },
  { id: 'fr14', name: 'ナント Y', shortName: 'NNY', city: 'ナント', country: 'FRA', primaryColor: '#FFF200', secondaryColor: '#00A651', pattern: 'stripes-vertical', shape: 'shield', basePower: 64 },
  { id: 'fr15', name: 'オセール W', shortName: 'AXW', city: 'オセール', country: 'FRA', primaryColor: '#FFFFFF', secondaryColor: '#0053A0', pattern: 'halves-vertical', shape: 'shield', basePower: 63 },
  { id: 'fr16', name: 'ルアーヴル S', shortName: 'LHS', city: 'ル・アーヴル', country: 'FRA', primaryColor: '#87D8F7', secondaryColor: '#002B49', pattern: 'halves-vertical', shape: 'shield', basePower: 62 },
  { id: 'fr17', name: 'アンジェ K', shortName: 'AGK', city: 'アンジェ', country: 'FRA', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'diamond', basePower: 61 },
  { id: 'fr18', name: 'サンテティエンヌ G', shortName: 'SEG', city: 'サンテティエンヌ', country: 'FRA', primaryColor: '#007A3D', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 62 }
];

// 5大リーグ以外の欧州各国主要クラブ（ポルトガル・オランダ・ベルギー・スコットランド・トルコ・北欧・東欧等）
const OTHER_EURO_CLUBS_DEFINITIONS = [
  // ポルトガル (POR)
  { id: 'pt01', name: 'テージョ G', shortName: 'TJG', city: 'リスボン', country: 'POR', primaryColor: '#006633', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 70 },
  { id: 'pt02', name: 'ポルト B', shortName: 'PTB', city: 'ポルト', country: 'POR', primaryColor: '#003399', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 70 },
  { id: 'pt03', name: 'リスボン R', shortName: 'LBR', city: 'リスボン', country: 'POR', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'circle', basePower: 70 },
  { id: 'pt04', name: 'ブラガ R', shortName: 'BGR', city: 'ブラガ', country: 'POR', primaryColor: '#CC0000', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 66 },
  { id: 'pt05', name: 'ギマランイス W', shortName: 'GMW', city: 'ギマランイス', country: 'POR', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 63 },
  // オランダ (NED)
  { id: 'nl01', name: 'アイントホーフェン R', shortName: 'EHR', city: 'アイントホーフェン', country: 'NED', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 70 },
  { id: 'nl02', name: 'アムステルダム W', shortName: 'AMW', city: 'アムステルダム', country: 'NED', primaryColor: '#FFFFFF', secondaryColor: '#D2122E', pattern: 'split-vertical', shape: 'circle', basePower: 69 },
  { id: 'nl03', name: 'ロッテルダム R', shortName: 'RTR', city: 'ロッテルダム', country: 'NED', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'circle', basePower: 69 },
  { id: 'nl04', name: 'アルクマール R', shortName: 'AKR', city: 'アルクマール', country: 'NED', primaryColor: '#DB0020', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 65 },
  { id: 'nl05', name: 'トゥウェンテ R', shortName: 'TWR', city: 'エンスヘデ', country: 'NED', primaryColor: '#D9141C', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 64 },
  { id: 'nl06', name: 'ユトレヒト R', shortName: 'UTR', city: 'ユトレヒト', country: 'NED', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 62 },
  // ベルギー (BEL)
  { id: 'be01', name: 'ブルージュ B', shortName: 'BRB', city: 'ブルージュ', country: 'BEL', primaryColor: '#0057A6', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'shield', basePower: 68 },
  { id: 'be02', name: 'ブラバン Y', shortName: 'BBY', city: 'ブリュッセル', country: 'BEL', primaryColor: '#FFD100', secondaryColor: '#003B79', pattern: 'halves-vertical', shape: 'circle', basePower: 66 },
  { id: 'be03', name: 'ブリュッセル V', shortName: 'BRV', city: 'ブリュッセル', country: 'BEL', primaryColor: '#5B2B82', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 66 },
  { id: 'be04', name: 'ゲント B', shortName: 'GTB', city: 'ゲント', country: 'BEL', primaryColor: '#004B93', secondaryColor: '#FFFFFF', pattern: 'chevron-down', shape: 'shield', basePower: 64 },
  { id: 'be05', name: 'ヘンク B', shortName: 'GNB', city: 'ヘンク', country: 'BEL', primaryColor: '#0055A4', secondaryColor: '#FFFFFF', pattern: 'quarters', shape: 'shield', basePower: 63 },
  // スコットランド (SCO)
  { id: 'sc01', name: 'グラスゴー G', shortName: 'GLG', city: 'グラスゴー', country: 'SCO', primaryColor: '#008A45', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'circle', basePower: 68 },
  { id: 'sc02', name: 'クライド B', shortName: 'CLB', city: 'グラスゴー', country: 'SCO', primaryColor: '#0033A0', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 67 },
  { id: 'sc03', name: 'エディンバラ M', shortName: 'EDM', city: 'エディンバラ', country: 'SCO', primaryColor: '#7A1C32', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 61 },
  { id: 'sc04', name: 'アバディーン R', shortName: 'ABR', city: 'アバディーン', country: 'SCO', primaryColor: '#D61E2A', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 60 },
  // トルコ (TUR)
  { id: 'tr01', name: 'ボスポラス Y', shortName: 'BPY', city: 'イスタンブール', country: 'TUR', primaryColor: '#FDB912', secondaryColor: '#A90432', pattern: 'halves-vertical', shape: 'shield', basePower: 69 },
  { id: 'tr02', name: 'カドゥキョイ Y', shortName: 'KDY', city: 'イスタンブール', country: 'TUR', primaryColor: '#FFED00', secondaryColor: '#002D72', pattern: 'stripes-vertical', shape: 'shield', basePower: 68 },
  { id: 'tr03', name: 'イスタンブール K', shortName: 'ISK', city: 'イスタンブール', country: 'TUR', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 66 },
  { id: 'tr04', name: 'トラブゾン M', shortName: 'TBM', city: 'トラブゾン', country: 'TUR', primaryColor: '#7A0026', secondaryColor: '#6DCFF6', pattern: 'halves-vertical', shape: 'shield', basePower: 63 },
  { id: 'tr05', name: 'マルマラ O', shortName: 'MMO', city: 'イスタンブール', country: 'TUR', primaryColor: '#F37021', secondaryColor: '#002B49', pattern: 'quarters', shape: 'circle', basePower: 61 },
  // オーストリア (AUT)
  { id: 'at01', name: 'ザルツブルク W', shortName: 'SBW', city: 'ザルツブルク', country: 'AUT', primaryColor: '#FFFFFF', secondaryColor: '#DB0A40', pattern: 'sash-diagonal', shape: 'shield', basePower: 67 },
  { id: 'at02', name: 'グラーツ K', shortName: 'GZK', city: 'グラーツ', country: 'AUT', primaryColor: '#111111', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 65 },
  { id: 'at03', name: 'ウィーン G', shortName: 'WNG', city: 'ウィーン', country: 'AUT', primaryColor: '#008A45', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 63 },
  { id: 'at04', name: 'リンツ K', shortName: 'LNK', city: 'リンツ', country: 'AUT', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'diamond', basePower: 61 },
  // スイス (SUI)
  { id: 'ch01', name: 'ベルン Y', shortName: 'BNY', city: 'ベルン', country: 'SUI', primaryColor: '#FFD100', secondaryColor: '#000000', pattern: 'halves-vertical', shape: 'circle', basePower: 66 },
  { id: 'ch02', name: 'バーゼル R', shortName: 'BZR', city: 'バーゼル', country: 'SUI', primaryColor: '#D61E2A', secondaryColor: '#004B93', pattern: 'halves-vertical', shape: 'shield', basePower: 64 },
  { id: 'ch03', name: 'ジュネーヴ M', shortName: 'GVM', city: 'ジュネーヴ', country: 'SUI', primaryColor: '#7A1C32', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 62 },
  { id: 'ch04', name: 'ルガーノ K', shortName: 'LGK', city: 'ルガーノ', country: 'SUI', primaryColor: '#111111', secondaryColor: '#FFFFFF', pattern: 'chevron-down', shape: 'shield', basePower: 61 },
  // ギリシャ (GRE)
  { id: 'gr01', name: 'ピレウス R', shortName: 'PRR', city: 'ピレウス', country: 'GRE', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'circle', basePower: 66 },
  { id: 'gr02', name: 'テッサロニキ K', shortName: 'TSK', city: 'テッサロニキ', country: 'GRE', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 65 },
  { id: 'gr03', name: 'アテネ Y', shortName: 'ATY', city: 'アテネ', country: 'GRE', primaryColor: '#FDB913', secondaryColor: '#000000', pattern: 'halves-vertical', shape: 'shield', basePower: 64 },
  { id: 'gr04', name: 'アッティカ G', shortName: 'ATG', city: 'アテネ', country: 'GRE', primaryColor: '#007A3D', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 63 },
  // デンマーク (DEN)
  { id: 'dk01', name: 'コペンハーゲン W', shortName: 'CPW', city: 'コペンハーゲン', country: 'DEN', primaryColor: '#FFFFFF', secondaryColor: '#0033A0', pattern: 'circle-center', shape: 'circle', basePower: 66 },
  { id: 'dk02', name: 'ミッティラン K', shortName: 'MTK', city: 'ヘアニング', country: 'DEN', primaryColor: '#111111', secondaryColor: '#E30613', pattern: 'sash-diagonal', shape: 'shield', basePower: 64 },
  { id: 'dk03', name: 'ブレンビー Y', shortName: 'BDY', city: 'ブレンビー', country: 'DEN', primaryColor: '#FFE100', secondaryColor: '#003399', pattern: 'halves-vertical', shape: 'shield', basePower: 62 },
  { id: 'dk04', name: 'ノアシェラン R', shortName: 'NRR', city: 'ファルム', country: 'DEN', primaryColor: '#D61E2A', secondaryColor: '#FFCC00', pattern: 'quarters', shape: 'shield', basePower: 61 },
  // チェコ (CZE)
  { id: 'cz01', name: 'プラハ M', shortName: 'PRM', city: 'プラハ', country: 'CZE', primaryColor: '#8B0000', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 66 },
  { id: 'cz02', name: 'ボヘミア R', shortName: 'BHR', city: 'プラハ', country: 'CZE', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 65 },
  { id: 'cz03', name: 'プルゼニ R', shortName: 'PLR', city: 'プルゼニ', country: 'CZE', primaryColor: '#E30613', secondaryColor: '#004B93', pattern: 'stripes-vertical', shape: 'shield', basePower: 63 },
  { id: 'cz04', name: 'ボレスラフ B', shortName: 'MBB', city: 'ボレスラフ', country: 'CZE', primaryColor: '#0055A4', secondaryColor: '#FFFFFF', pattern: 'chevron-down', shape: 'shield', basePower: 59 },
  // ノルウェー (NOR)
  { id: 'no01', name: 'ボードー Y', shortName: 'BDY', city: 'ボードー', country: 'NOR', primaryColor: '#FFD100', secondaryColor: '#111111', pattern: 'halves-horizontal', shape: 'shield', basePower: 65 },
  { id: 'no02', name: 'モルデ B', shortName: 'MDB', city: 'モルデ', country: 'NOR', primaryColor: '#0055A4', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 62 },
  { id: 'no03', name: 'ベルゲン R', shortName: 'BGR', city: 'ベルゲン', country: 'NOR', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 60 },
  // スウェーデン (SWE)
  { id: 'se01', name: 'マルメ S', shortName: 'MMS', city: 'マルメ', country: 'SWE', primaryColor: '#56A0D3', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 63 },
  { id: 'se02', name: 'ストックホルム B', shortName: 'STB', city: 'ストックホルム', country: 'SWE', primaryColor: '#004B93', secondaryColor: '#75B2DD', pattern: 'stripes-vertical', shape: 'shield', basePower: 61 },
  { id: 'se03', name: 'エルフスボリ Y', shortName: 'EBY', city: 'ボロース', country: 'SWE', primaryColor: '#FFD100', secondaryColor: '#111111', pattern: 'halves-vertical', shape: 'circle', basePower: 60 },
  // クロアチア (CRO)
  { id: 'hr01', name: 'ザグレブ B', shortName: 'ZGB', city: 'ザグレブ', country: 'CRO', primaryColor: '#004B93', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 66 },
  { id: 'hr02', name: 'スプリト W', shortName: 'SPW', city: 'スプリト', country: 'CRO', primaryColor: '#FFFFFF', secondaryColor: '#004B93', pattern: 'halves-vertical', shape: 'shield', basePower: 62 },
  { id: 'hr03', name: 'リエカ W', shortName: 'RJW', city: 'リエカ', country: 'CRO', primaryColor: '#FFFFFF', secondaryColor: '#00AEEF', pattern: 'sash-diagonal', shape: 'shield', basePower: 60 },
  // ウクライナ (UKR)
  { id: 'ua01', name: 'ドネツク O', shortName: 'DNO', city: 'ドネツク', country: 'UKR', primaryColor: '#F37021', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'shield', basePower: 67 },
  { id: 'ua02', name: 'キーウ W', shortName: 'KVW', city: 'キーウ', country: 'UKR', primaryColor: '#FFFFFF', secondaryColor: '#0055A4', pattern: 'sash-diagonal', shape: 'diamond', basePower: 64 },
  { id: 'ua03', name: 'ジトーミル G', shortName: 'ZTG', city: 'ジトーミル', country: 'UKR', primaryColor: '#007A3D', secondaryColor: '#FFD100', pattern: 'halves-vertical', shape: 'shield', basePower: 59 },
  // セルビア (SRB)
  { id: 'rs01', name: 'ベオグラード R', shortName: 'BGR', city: 'ベオグラード', country: 'SRB', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 66 },
  { id: 'rs02', name: 'サヴァ K', shortName: 'SVK', city: 'ベオグラード', country: 'SRB', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 62 },
  { id: 'rs03', name: 'トポラ B', shortName: 'TPB', city: 'トポラ', country: 'SRB', primaryColor: '#0055A4', secondaryColor: '#FFFFFF', pattern: 'quarters', shape: 'shield', basePower: 58 },
  // ポーランド (POL)
  { id: 'pl01', name: 'ワルシャワ W', shortName: 'WSW', city: 'ワルシャワ', country: 'POL', primaryColor: '#FFFFFF', secondaryColor: '#006633', pattern: 'sash-diagonal', shape: 'shield', basePower: 63 },
  { id: 'pl02', name: 'ビャウィストク Y', shortName: 'BSY', city: 'ビャウィストク', country: 'POL', primaryColor: '#FFD100', secondaryColor: '#E30613', pattern: 'stripes-vertical', shape: 'shield', basePower: 61 },
  { id: 'pl03', name: 'ポズナン B', shortName: 'PZB', city: 'ポズナン', country: 'POL', primaryColor: '#004B93', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 61 },
  // その他欧州各国
  { id: 'hu01', name: 'ブダペスト G', shortName: 'BPG', city: 'ブダペスト', country: 'HUN', primaryColor: '#007A3D', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 63 },
  { id: 'ro01', name: 'ブカレスト R', shortName: 'BCR', city: 'ブカレスト', country: 'ROU', primaryColor: '#E30613', secondaryColor: '#0033A0', pattern: 'stripes-vertical', shape: 'shield', basePower: 62 },
  { id: 'bg01', name: 'ラズグラド G', shortName: 'RZG', city: 'ラズグラド', country: 'BUL', primaryColor: '#008A45', secondaryColor: '#FFFFFF', pattern: 'chevron-down', shape: 'shield', basePower: 62 },
  { id: 'sk01', name: 'ブラチスラヴァ S', shortName: 'BTS', city: 'ブラチスラヴァ', country: 'SVK', primaryColor: '#56A0D3', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 62 },
  { id: 'si01', name: 'リュブリャナ G', shortName: 'LJG', city: 'リュブリャナ', country: 'SVN', primaryColor: '#008A45', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 60 },
  { id: 'si02', name: 'ツェリェ S', shortName: 'CJS', city: 'ツェリェ', country: 'SVN', primaryColor: '#56A0D3', secondaryColor: '#FFD100', pattern: 'sash-diagonal', shape: 'shield', basePower: 59 },
  { id: 'cy01', name: 'ニコシア Y', shortName: 'NCY', city: 'ニコシア', country: 'CYP', primaryColor: '#FFD100', secondaryColor: '#0033A0', pattern: 'halves-vertical', shape: 'shield', basePower: 61 },
  { id: 'cy02', name: 'パフォス B', shortName: 'PFB', city: 'パフォス', country: 'CYP', primaryColor: '#0055A4', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 59 },
  { id: 'az01', name: 'バクー K', shortName: 'BKK', city: 'アグダム', country: 'AZE', primaryColor: '#000000', secondaryColor: '#FFFFFF', pattern: 'quarters', shape: 'shield', basePower: 63 },
  { id: 'il01', name: 'テルアビブ Y', shortName: 'TLY', city: 'テルアビブ', country: 'ISR', primaryColor: '#FFD100', secondaryColor: '#0033A0', pattern: 'halves-vertical', shape: 'shield', basePower: 62 },
  { id: 'ie01', name: 'ダブリン G', shortName: 'DBG', city: 'ダブリン', country: 'IRL', primaryColor: '#008A45', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 58 },
  { id: 'is01', name: 'レイキャヴィーク R', shortName: 'RYR', city: 'レイキャヴィーク', country: 'ISL', primaryColor: '#E30613', secondaryColor: '#000000', pattern: 'stripes-vertical', shape: 'shield', basePower: 58 },
  { id: 'fi01', name: 'ヘルシンキ B', shortName: 'HLB', city: 'ヘルシンキ', country: 'FIN', primaryColor: '#004B93', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 59 }
];

// 欧州主要・各国クラブまとめ（activeCountry 以外の海外リーグ＋その他欧州を対称返却）
function getEuropeanMajorClubDefinitions() {
  const options = arguments[0] || {};
  const activeCC = options && options.includeAll
    ? null
    : String((options && options.countryCode) || (typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG')).toUpperCase();
  const engList = (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS))
    ? CLUB_DEFINITIONS.map(c => ({ ...c, country: 'ENG' }))
    : [];
  const pools = [
    { code: 'ENG', list: engList },
    { code: 'ESP', list: SPAIN_CLUBS_DEFINITIONS },
    { code: 'ITA', list: ITALY_CLUBS_DEFINITIONS },
    { code: 'GER', list: GERMANY_CLUBS_DEFINITIONS },
    { code: 'FRA', list: FRANCE_CLUBS_DEFINITIONS }
  ];
  const out = [];
  for (const p of pools) {
    if (activeCC && p.code === activeCC) continue;
    out.push(...p.list);
  }
  out.push(...OTHER_EURO_CLUBS_DEFINITIONS);
  return out;
}

// スペイン2部（ラ・リーガ2部相当）：22クラブ（世界共通 basePower: 50〜58）
const SPAIN_D2_CLUBS_DEFINITIONS = [
  { id: 'es_d2_01', name: 'アルメリア R', shortName: 'ALR', city: 'アルメリア', country: 'ESP', primaryColor: '#EE1C25', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 58 },
  { id: 'es_d2_02', name: 'グラナダ R', shortName: 'GRN', city: 'グラナダ', country: 'ESP', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 58 },
  { id: 'es_d2_03', name: 'カディス Y', shortName: 'CDY', city: 'カディス', country: 'ESP', primaryColor: '#FFE600', secondaryColor: '#004B9B', pattern: 'halves-vertical', shape: 'shield', basePower: 57 },
  { id: 'es_d2_04', name: 'エルチェ G', shortName: 'ELG', city: 'エルチェ', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#008B45', pattern: 'band-horizontal', shape: 'shield', basePower: 57 },
  { id: 'es_d2_05', name: 'トゥリア B', shortName: 'TRB', city: 'バレンシア', country: 'ESP', primaryColor: '#004D98', secondaryColor: '#A50044', pattern: 'stripes-vertical', shape: 'circle', basePower: 57 },
  { id: 'es_d2_06', name: 'エイバル R', shortName: 'EBR', city: 'エイバル', country: 'ESP', primaryColor: '#A50044', secondaryColor: '#004D98', pattern: 'stripes-vertical', shape: 'shield', basePower: 56 },
  { id: 'es_d2_07', name: 'オビエド B', shortName: 'OVB', city: 'オビエド', country: 'ESP', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 56 },
  { id: 'es_d2_08', name: 'ヒホン R', shortName: 'GJR', city: 'ヒホン', country: 'ESP', primaryColor: '#E20613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 56 },
  { id: 'es_d2_09', name: 'サンタンデール G', shortName: 'STG', city: 'サンタンデール', country: 'ESP', primaryColor: '#008C45', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'circle', basePower: 55 },
  { id: 'es_d2_10', name: 'サラゴサ W', shortName: 'ZGW', city: 'サラゴサ', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#00539F', pattern: 'sash-diagonal', shape: 'shield', basePower: 55 },
  { id: 'es_d2_11', name: 'テネリフェ B', shortName: 'TNB', city: 'サンタ・クルス', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#0055A5', pattern: 'cross-center', shape: 'circle', basePower: 55 },
  { id: 'es_d2_12', name: 'ブルゴス W', shortName: 'BGW', city: 'ブルゴス', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 54 },
  { id: 'es_d2_13', name: 'ウエスカ B', shortName: 'HSB', city: 'ウエスカ', country: 'ESP', primaryColor: '#004D98', secondaryColor: '#A50044', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'es_d2_14', name: 'ミランダ R', shortName: 'MRR', city: 'ミランダ・デ・エブロ', country: 'ESP', primaryColor: '#D4001F', secondaryColor: '#111111', pattern: 'halves-vertical', shape: 'shield', basePower: 53 },
  { id: 'es_d2_15', name: 'アルバセテ W', shortName: 'ABW', city: 'アルバセテ', country: 'ESP', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'circle-center', shape: 'shield', basePower: 53 },
  { id: 'es_d2_16', name: 'カルタヘナ B', shortName: 'CTB', city: 'カルタヘナ', country: 'ESP', primaryColor: '#111111', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 53 },
  { id: 'es_d2_17', name: 'フェロル G', shortName: 'FRG', city: 'フェロル', country: 'ESP', primaryColor: '#007A3D', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 52 },
  { id: 'es_d2_18', name: 'アコルーニャ B', shortName: 'ACB', city: 'ア・コルーニャ', country: 'ESP', primaryColor: '#00539F', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'circle', basePower: 54 },
  { id: 'es_d2_19', name: 'マラガ B', shortName: 'MGB', city: 'マラガ', country: 'ESP', primaryColor: '#0072CE', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'es_d2_20', name: 'カステリョン B', shortName: 'CSB', city: 'カステリョン', country: 'ESP', primaryColor: '#111111', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 51 },
  { id: 'es_d2_21', name: 'コルドバ G', shortName: 'CRG', city: 'コルドバ', country: 'ESP', primaryColor: '#008C45', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 51 },
  { id: 'es_d2_22', name: 'エルダ R', shortName: 'EDR', city: 'エルダ', country: 'ESP', primaryColor: '#004D98', secondaryColor: '#C8102E', pattern: 'stripes-vertical', shape: 'shield', basePower: 50 }
];
// イタリア2部（セリエB相当）：20クラブ（世界共通 basePower: 50〜58）
const ITALY_D2_CLUBS_DEFINITIONS = [
  { id: 'it_d2_01', name: 'サッスオーロ G', shortName: 'SSG', city: 'サッスオーロ', country: 'ITA', primaryColor: '#00A752', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 58 },
  { id: 'it_d2_02', name: 'リグーリア B', shortName: 'LGB', city: 'ジェノヴァ', country: 'ITA', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'band-horizontal', shape: 'shield', basePower: 57 },
  { id: 'it_d2_03', name: 'クレモナ R', shortName: 'CMR', city: 'クレモナ', country: 'ITA', primaryColor: '#8B8D8E', secondaryColor: '#C8102E', pattern: 'stripes-vertical', shape: 'shield', basePower: 57 },
  { id: 'it_d2_04', name: 'パレルモ P', shortName: 'PLP', city: 'パレルモ', country: 'ITA', primaryColor: '#F48FB1', secondaryColor: '#111111', pattern: 'halves-vertical', shape: 'shield', basePower: 57 },
  { id: 'it_d2_05', name: 'ピサ B', shortName: 'PSB', city: 'ピサ', country: 'ITA', primaryColor: '#004B9B', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 56 },
  { id: 'it_d2_06', name: 'スペツィア W', shortName: 'SPW', city: 'ラ・スペツィア', country: 'ITA', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'circle', basePower: 56 },
  { id: 'it_d2_07', name: 'フロジノーネ Y', shortName: 'FRY', city: 'フロジノーネ', country: 'ITA', primaryColor: '#FFD100', secondaryColor: '#00539F', pattern: 'sash-diagonal', shape: 'shield', basePower: 56 },
  { id: 'it_d2_08', name: 'サレルノ M', shortName: 'SLM', city: 'サレルノ', country: 'ITA', primaryColor: '#7A1C20', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 55 },
  { id: 'it_d2_09', name: 'ブレシア B', shortName: 'BRB', city: 'ブレシア', country: 'ITA', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'chevron-down', shape: 'shield', basePower: 55 },
  { id: 'it_d2_10', name: 'バーリ W', shortName: 'BAW', city: 'バーリ', country: 'ITA', primaryColor: '#FFFFFF', secondaryColor: '#E20613', pattern: 'halves-vertical', shape: 'shield', basePower: 55 },
  { id: 'it_d2_11', name: 'モデナ Y', shortName: 'MDY', city: 'モデナ', country: 'ITA', primaryColor: '#FFE100', secondaryColor: '#003399', pattern: 'halves-horizontal', shape: 'shield', basePower: 54 },
  { id: 'it_d2_12', name: 'カタンザーロ Y', shortName: 'CZY', city: 'カタンザーロ', country: 'ITA', primaryColor: '#FFD100', secondaryColor: '#D4001F', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'it_d2_13', name: 'チェゼーナ W', shortName: 'CSW', city: 'チェゼーナ', country: 'ITA', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'quarters', shape: 'shield', basePower: 54 },
  { id: 'it_d2_14', name: 'レッジョ M', shortName: 'RGM', city: 'レッジョ・エミリア', country: 'ITA', primaryColor: '#7A1C20', secondaryColor: '#FFFFFF', pattern: 'split-vertical', shape: 'shield', basePower: 53 },
  { id: 'it_d2_15', name: 'チッタデッラ M', shortName: 'CTM', city: 'チッタデッラ', country: 'ITA', primaryColor: '#7A1C20', secondaryColor: '#FFD100', pattern: 'halves-vertical', shape: 'circle', basePower: 53 },
  { id: 'it_d2_16', name: 'コゼンツァ R', shortName: 'CZR', city: 'コゼンツァ', country: 'ITA', primaryColor: '#C8102E', secondaryColor: '#0038A8', pattern: 'stripes-vertical', shape: 'shield', basePower: 52 },
  { id: 'it_d2_17', name: 'ボルツァーノ W', shortName: 'BZW', city: 'ボルツァーノ', country: 'ITA', primaryColor: '#FFFFFF', secondaryColor: '#E20613', pattern: 'sash-diagonal', shape: 'shield', basePower: 52 },
  { id: 'it_d2_18', name: 'マントヴァ R', shortName: 'MNR', city: 'マントヴァ', country: 'ITA', primaryColor: '#FFFFFF', secondaryColor: '#E20613', pattern: 'band-horizontal', shape: 'shield', basePower: 51 },
  { id: 'it_d2_19', name: 'スタビア Y', shortName: 'SBY', city: 'カステッランマーレ', country: 'ITA', primaryColor: '#FFD100', secondaryColor: '#0038A8', pattern: 'stripes-vertical', shape: 'shield', basePower: 51 },
  { id: 'it_d2_20', name: 'カッラーラ B', shortName: 'CRB', city: 'カッラーラ', country: 'ITA', primaryColor: '#0055A5', secondaryColor: '#FFD100', pattern: 'halves-vertical', shape: 'shield', basePower: 50 }
];

// ドイツ2部（2.ブンデスリーガ相当）：18クラブ（世界共通 basePower: 50〜58）
const GERMANY_D2_CLUBS_DEFINITIONS = [
  { id: 'de_d2_01', name: 'ハンブルク B', shortName: 'HBB', city: 'ハンブルク', country: 'GER', primaryColor: '#005CA9', secondaryColor: '#FFFFFF', pattern: 'diamond', shape: 'shield', basePower: 58 },
  { id: 'de_d2_02', name: 'ケルン W', shortName: 'KLW', city: 'ケルン', country: 'GER', primaryColor: '#FFFFFF', secondaryColor: '#E30613', pattern: 'circle-center', shape: 'circle', basePower: 58 },
  { id: 'de_d2_03', name: 'ゲルゼン B', shortName: 'GZB', city: 'ゲルゼンキルヒェン', country: 'GER', primaryColor: '#004D9D', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 57 },
  { id: 'de_d2_04', name: 'ベルリン B', shortName: 'BLB', city: 'ベルリン', country: 'GER', primaryColor: '#005CA9', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 57 },
  { id: 'de_d2_05', name: 'デュッセルドルフ R', shortName: 'DSR', city: 'デュッセルドルフ', country: 'GER', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'circle', basePower: 56 },
  { id: 'de_d2_06', name: 'ハノーファー R', shortName: 'HNR', city: 'ハノーファー', country: 'GER', primaryColor: '#E30613', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'circle', basePower: 56 },
  { id: 'de_d2_07', name: 'ニュルンベルク M', shortName: 'NBM', city: 'ニュルンベルク', country: 'GER', primaryColor: '#8B0020', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 55 },
  { id: 'de_d2_08', name: 'カイザースラウテルン R', shortName: 'KLR', city: 'カイザースラウテルン', country: 'GER', primaryColor: '#D4001F', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 55 },
  { id: 'de_d2_09', name: 'カールスルーエ B', shortName: 'KSB', city: 'カールスルーエ', country: 'GER', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'circle', basePower: 55 },
  { id: 'de_d2_10', name: 'パダーボルン B', shortName: 'PBB', city: 'パダーボルン', country: 'GER', primaryColor: '#005CA9', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'de_d2_11', name: 'ダルムシュタット B', shortName: 'DMB', city: 'ダルムシュタット', country: 'GER', primaryColor: '#004E9E', secondaryColor: '#FFFFFF', pattern: 'quarters', shape: 'shield', basePower: 54 },
  { id: 'de_d2_12', name: 'フュルト G', shortName: 'FRG', city: 'フュルト', country: 'GER', primaryColor: '#008C45', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 53 },
  { id: 'de_d2_13', name: 'マクデブルク B', shortName: 'MGB', city: 'マクデブルク', country: 'GER', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 53 },
  { id: 'de_d2_14', name: 'エルフェアスベルク W', shortName: 'ELW', city: 'シュピーゼン', country: 'GER', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'sash-diagonal', shape: 'shield', basePower: 53 },
  { id: 'de_d2_15', name: 'ブラウンシュヴァイク Y', shortName: 'BSY', city: 'ブラウンシュヴァイク', country: 'GER', primaryColor: '#FFD100', secondaryColor: '#004B9B', pattern: 'halves-vertical', shape: 'shield', basePower: 52 },
  { id: 'de_d2_16', name: 'ミュンスター G', shortName: 'MNG', city: 'ミュンスター', country: 'GER', primaryColor: '#007A3D', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 51 },
  { id: 'de_d2_17', name: 'ウルム W', shortName: 'ULW', city: 'ウルム', country: 'GER', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 50 },
  { id: 'de_d2_18', name: 'レーゲンスブルク R', shortName: 'RGR', city: 'レーゲンスブルク', country: 'GER', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'halves-horizontal', shape: 'shield', basePower: 50 }
];

// フランス2部（リーグ・ドゥ相当）：18クラブ（世界共通 basePower: 49〜57）
const FRANCE_D2_CLUBS_DEFINITIONS = [
  { id: 'fr_d2_01', name: 'メス M', shortName: 'MZM', city: 'メス', country: 'FRA', primaryColor: '#7A1C20', secondaryColor: '#FFFFFF', pattern: 'cross-center', shape: 'shield', basePower: 57 },
  { id: 'fr_d2_02', name: 'ロリアン O', shortName: 'LRO', city: 'ロリアン', country: 'FRA', primaryColor: '#F37021', secondaryColor: '#111111', pattern: 'halves-vertical', shape: 'shield', basePower: 57 },
  { id: 'fr_d2_03', name: 'セーヌ B', shortName: 'SNB', city: 'パリ', country: 'FRA', primaryColor: '#0038A8', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'circle', basePower: 56 },
  { id: 'fr_d2_04', name: 'クレルモン R', shortName: 'CLR', city: 'クレルモン', country: 'FRA', primaryColor: '#C8102E', secondaryColor: '#0038A8', pattern: 'halves-vertical', shape: 'shield', basePower: 55 },
  { id: 'fr_d2_05', name: 'ギャンガン R', shortName: 'GGR', city: 'ギャンガン', country: 'FRA', primaryColor: '#E30613', secondaryColor: '#111111', pattern: 'stripes-vertical', shape: 'shield', basePower: 55 },
  { id: 'fr_d2_06', name: 'カーン B', shortName: 'CNB', city: 'カーン', country: 'FRA', primaryColor: '#004B9B', secondaryColor: '#E30613', pattern: 'stripes-vertical', shape: 'shield', basePower: 54 },
  { id: 'fr_d2_07', name: 'アミアン W', shortName: 'AMW', city: 'アミアン', country: 'FRA', primaryColor: '#FFFFFF', secondaryColor: '#111111', pattern: 'split-vertical', shape: 'shield', basePower: 54 },
  { id: 'fr_d2_08', name: 'グルノーブル B', shortName: 'GNB', city: 'グルノーブル', country: 'FRA', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'sash-diagonal', shape: 'shield', basePower: 54 },
  { id: 'fr_d2_09', name: 'バスティア B', shortName: 'BSB', city: 'バスティア', country: 'FRA', primaryColor: '#00539F', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 53 },
  { id: 'fr_d2_10', name: 'アジャクシオ R', shortName: 'AJR', city: 'アジャクシオ', country: 'FRA', primaryColor: '#E30613', secondaryColor: '#FFFFFF', pattern: 'stripes-vertical', shape: 'shield', basePower: 53 },
  { id: 'fr_d2_11', name: 'ラヴァル O', shortName: 'LVO', city: 'ラヴァル', country: 'FRA', primaryColor: '#FF6600', secondaryColor: '#111111', pattern: 'halves-horizontal', shape: 'shield', basePower: 53 },
  { id: 'fr_d2_12', name: 'ポー Y', shortName: 'PAY', city: 'ポー', country: 'FRA', primaryColor: '#FFD100', secondaryColor: '#004B9B', pattern: 'band-horizontal', shape: 'shield', basePower: 52 },
  { id: 'fr_d2_13', name: 'ロデーズ R', shortName: 'RDR', city: 'ロデーズ', country: 'FRA', primaryColor: '#C8102E', secondaryColor: '#FFD100', pattern: 'stripes-vertical', shape: 'shield', basePower: 52 },
  { id: 'fr_d2_14', name: 'アヌシー R', shortName: 'ANR', city: 'アヌシー', country: 'FRA', primaryColor: '#E20613', secondaryColor: '#FFFFFF', pattern: 'halves-vertical', shape: 'shield', basePower: 51 },
  { id: 'fr_d2_15', name: 'ダンケルク B', shortName: 'DKB', city: 'ダンケルク', country: 'FRA', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', pattern: 'stripes-horizontal', shape: 'shield', basePower: 51 },
  { id: 'fr_d2_16', name: 'トロワ B', shortName: 'TRB', city: 'トロワ', country: 'FRA', primaryColor: '#0053A0', secondaryColor: '#FFFFFF', pattern: 'circle-center', shape: 'shield', basePower: 51 },
  { id: 'fr_d2_17', name: 'サンドニ G', shortName: 'SDG', city: 'サン・トゥアン', country: 'FRA', primaryColor: '#007A3D', secondaryColor: '#FFFFFF', pattern: 'band-horizontal', shape: 'circle', basePower: 50 },
  { id: 'fr_d2_18', name: 'マルティーグ Y', shortName: 'MTY', city: 'マルティーグ', country: 'FRA', primaryColor: '#FFD100', secondaryColor: '#C8102E', pattern: 'stripes-vertical', shape: 'shield', basePower: 49 }
];

// 全プレイ可能リーグ（ENG D2〜D4・欧州4カ国 D1〜D2）226クラブ固有の紹介文
const CLUB_CUSTOM_DESCRIPTIONS = {
  // ===== イングランド2部 (ENG-D2) =====
  c01: '巨大スタジアムと熱い労働者街の誇りを背に1部即時復帰を狙う東ロンドンの雄',
  c02: 'スピード豊かなサイドアタックと鋭い縦の推進力を武器とする中部の実力派',
  c03: '規律ある守備ブロックと堅実なゲーム運びで昇格戦線をリードする北部の古豪',
  c04: '育成アカデミーの質に定評があり若手の勢いでトップリーグ返り咲きを狙う港町クラブ',
  c05: '激しい球際とセットプレーの強さで相手を圧倒する鉄鋼の街の伝統クラブ',
  c06: '北東部の熱い声援を受け確かな組織力で昇格圏争いに絡み続ける名門',
  c07: '豊富な1部経験とフィジカルの強さを武器に頂点奪還を目指す中部の古豪',
  c08: '攻撃的なパスワークと果敢なサイド攻撃で上位をうかがう東部のテクニカル集団',
  c09: '大胆な補強と高い個の突破力で昇格レースをかき回すロンドン近郊の挑戦者',
  c10: '1世紀以上の歴史を誇り粘り強い守備と団結力で上位を食う北西部の老舗',
  c11: '若手中心の機動力を前面に押し出し悲願の初昇格へ挑む南西部の雄',
  c12: '強固なフィジカルと空中戦の破壊力を伝統とする陶器の街のタフな古豪',
  c13: '丁寧なビルドアップとボール保持を哲学に掲げるウェールズ南部の技巧派',
  c14: '高い強度と直球のサイド攻撃でホーム要塞を築くウェールズの誇り高きクラブ',
  c15: '荒々しい熱気と肉弾戦を厭わない闘争心で難敵として恐れられる南東ロンドンの番人',
  c16: 'かつて国内王者に輝いた栄光の歴史を胸に再興を期すランカシャーの名門',
  c17: '洗練されたショートパスと機動力で中位からの躍進を狙う西ロンドンの古豪',
  c18: '大型投資による戦力刷新で一気にトップ戦線へ駆け上がろうとする中部の野心家',
  c19: '大観衆が詰めかける本拠地と不屈の闘志で復活の道を歩む伝統の白き雄',
  c20: '港町の熱狂的な声援を背にタフなプレスサッカーを展開する南海岸の古豪',
  c21: '世界的な注目を集める積極投資と勢いを武器に快進撃を続ける北ウェールズの話題株',
  c22: '地域密着の育成と堅実な戦術眼で上位への定着を目指すテムズ南岸の古豪',
  c23: '整ったインフラと豊富な歴史を土台にトップリーグ復帰への階段を登る北西部の名門',
  c24: '緻密な守備戦術と献身的なハードワークで格上に食らいつく東部の実直な挑戦者',

  // ===== イングランド3部 (ENG-D3) =====
  l1_01: 'リーグ屈指の攻撃力と若手発掘力で常に上位を賑わす東部の点取り屋集団',
  l1_02: 'データ重視の補強と前線からのハイプレスで昇格を狙うヨークシャーの雄',
  l1_03: '海辺の街の誇りを胸に鋭いカウンターと突破力で勝負する北西部の古豪',
  l1_04: '優れたアカデミー出身者を軸に再建と2部復帰を目指すテムズ川流域の実力派',
  l1_05: '戦術規律と粘り強い守備網で着実に勝ち点を積み上げる北部の伝統クラブ',
  l1_06: 'カップ戦制覇の記憶を胸に若手主体の機動力で復活を期す北西部の曲者',
  l1_07: '球際の強さとセットプレーの完成度で難攻不落の戦いを見せる中南部の闘将集団',
  l1_08: '緻密なパス交換と連動したプレスで上位をうかがう東ロンドンの地域密着クラブ',
  l1_09: 'サポーター共同所有の堅実経営と生え抜き育成が光る南西部の模範的クラブ',
  l1_10: 'フィジカル勝負とロングスローを含む多彩な攻撃で2部返り咲きを狙う北部のタフ軍団',
  l1_11: '積極的な強化と圧倒的なホームの勢いで連続昇格の波に乗る北西部の新鋭',
  l1_12: 'ベテランの老練さと激しい運動量を融合させた中部のしぶとい実力派',
  l1_13: '堅牢な最終ラインと集中した守備対応で接戦をものにするウェールズ国境の守備巧者',
  l1_14: '限られた予算を最大限に生かす規律と結束力で残留以上を狙う醸造の街の挑戦者',
  l1_15: '熱いダービー魂と縦に速い攻撃で上位食いを目論むブリストルの伝統クラブ',
  l1_16: '学究都市らしい知的な戦術運用と粘り強い守備組織で生き残る東部の堅実派',
  l1_17: '忠実な地元ファンに支えられ前線からの献身的な守備で戦う中部の古豪',
  l1_18: '恐れ知らずのポゼッション志向で独特のサッカーを貫く南東部の異端児',
  l1_19: '強固なフィジカルと徹底した組織守備で相手の長所を封じ込める堅守の刺客',
  l1_20: 'イングランド最北端の誇りと長距離遠征を味方にするタフな闘志のクラブ',
  l1_21: '長い歴史と地元の熱い結束を武器に中位定着を目指す陶業地帯の古豪',
  l1_22: 'コンパクトな陣形と素早い攻守切替で格上に挑む南西部の実直なクラブ',
  l1_23: '充実した練習施設を背景に若手育成と再浮上を図る北西海岸の新興クラブ',
  l1_24: '綺麗なパスワークとテンポ良いサイド展開で上位進出を狙うヨークシャーの技巧派',

  // ===== イングランド4部 (ENG-D4) =====
  l2_01: '4部屈指の大観衆と名門の矜持を背に上位カテゴリー返り咲きを狙う北部の巨人',
  l2_02: 'モダンなスタジアムとボール支配型サッカーで昇格候補に名を連ねる新都市クラブ',
  l2_03: '堅実な育成と勝負強いセットプレーで着実に上位へ迫る中部の古豪',
  l2_04: 'サポーターの手で再興を遂げた不屈の物語と闘志が宿る南ロンドンの市民クラブ',
  l2_05: '世界最古級の歴史を誇り攻撃的なパスサッカーで昇格を目指すノッティンガムの老舗',
  l2_06: '勢いある攻撃陣と熱い本拠地の後押しで連勝街道を走る中部の復活勢力',
  l2_07: '国内屈指の若手輩出実績を誇り自前育成の才能で勝負する鉄道の街のクラブ',
  l2_08: '強固な守備とフィジカル重視の戦い方で昇格戦線に食らいつく南東部の古豪',
  l2_09: '大胆な攻撃サッカーと技術重視の編成で観衆を沸かせる南西部の伝統クラブ',
  l2_10: '育成組織から次々と新星を送り出し未来を見据えた強化を進める東部のクラブ',
  l2_11: '海風吹く本拠地と泥臭いハードワークで相手を苦しめる北東海岸の老舗',
  l2_12: '名だたる出資陣のバックアップのもと野心的な昇格計画を描く北西部の新興勢力',
  l2_13: '統率された守備組織と鋭いカウンターで上位に肉薄する北西端の堅守軍団',
  l2_14: 'マージー川対岸のプライドと熱い声援を背に粘り強く戦う北西部の古豪',
  l2_15: '着実なステップアップとチーム一丸の規律で4部定着を果たした北部の堅実派',
  l2_16: '最小規模の予算ながら緻密な戦術と闘争心で奇跡を起こし続ける小兵の雄',
  l2_17: 'ウェールズの誇りと熱いサポーターの情熱を力に変える港町のタフな挑戦者',
  l2_18: '海辺の小都市から粘り強い団結力とカウンターで格上撃破を狙う北西部の伏兵',
  l2_19: '念願のフットボールリーグ参入を果たし勢いそのままに挑む南東ロンドンの新星',
  l2_20: '攻撃的なサイド攻撃と経験豊富な戦力で上位復帰を目指す北ロンドンの古豪',
  l2_21: 'かつて1部で戦った記憶を胸に名門復活の狼煙を上げるランカシャーの伝統クラブ',
  l2_22: '地域に根差した丁寧な育成とボールを大切にする姿勢で再建を図る北西部の老舗',
  l2_23: 'ハードワークとチームワークを最大の武器に泥臭く勝ち点を奪う南ロンドンの伏兵',
  l2_24: '環境配慮の独自経営哲学とモダンな攻撃戦術で異彩を放つ南西部の革新派',

  // ===== スペイン1部 (ESP-D1) =====
  es01: '圧倒的なスター軍団と欧州最多級の栄光を誇る首都の白き王者',
  es02: '世界最高峰の育成組織と華麗なパス哲学を継承するカタルーニャの巨人',
  es03: '鉄壁の組織守備と魂のこもった闘争心で二強に挑む首都の赤白軍団',
  es04: '地元育成の技巧派を軸に洗練されたポゼッションを体現するバスクの雄',
  es05: '欧州大会での勝負強さと熱狂的な本拠地を誇るアンダルシアの名門',
  es06: '小都市ながら卓越した編成と美しい連係サッカーで欧州常連となった黄色い強豪',
  es07: '地元出身選手のみを貫く誇り高き哲学と激しい運動量で戦うバスクの伝統クラブ',
  es08: '陽気な熱狂と創造性あふれる攻撃サッカーで観衆を魅了するセビージャの緑白勢力',
  es09: '長い栄光の歴史と若手育成の底力で欧州戦線復帰を目指す地中海沿岸の名門',
  es10: '大胆な攻撃戦術と巧みな補強戦略で一躍上位へ躍り出たカタルーニャの新興勢力',
  es11: '攻撃的なテクニシャンを揃え華麗なパスワークで挑むガリシアの古豪',
  es12: '堅牢な守備陣と鋭いロングカウンターで強豪を苦しめる地中海島の難敵',
  es13: '激しい球際とホームの圧倒的な一体感で格上を飲み込むナバラ州の熱血クラブ',
  es14: '徹底した組織プレスと球際の激しさで相手を封じ込める首都近郊の堅守軍団',
  es15: '大西洋の島から繊細なボールタッチと技術重視のパスサッカーを展開する技巧派',
  es16: '労働者街の熱気と果敢なハイプレスで強豪相手にも真っ向勝負を挑む首都の刺客',
  es17: '規律ある守備ブロックと献身的な走り込みで1部定着を続けるバスクの堅実派',
  es18: '豊かな育成伝統と勝負強いカウンターで上位浮上を狙うバルセロナの古豪',
  es19: '粘り強いチームワークと堅実な戦術で1部残留を懸けるカスティーリャの古豪',
  es20: '一体感ある組織守備とセットプレーの精度で番狂わせを起こす首都南部の挑戦者',

  // ===== イタリア1部 (ITA-D1) =====
  it01: '緻密な3バック戦術と盤石の選手層で国内と欧州の頂点を狙うミラノの黒青強豪',
  it02: '数々の欧州制覇を刻んだ華麗な伝統と鋭い縦の攻撃力を誇るミラノの赤黒名門',
  it03: '国内最多級の優勝歴と揺るぎない勝者のメンタリティを宿すトリノの白黒巨人',
  it04: '南イタリアの情熱と破壊力抜群の前線を武器に王座奪還へ燃える港町の強豪',
  it05: '革新的なマンツーマンプレスと優れた育成眼で欧州を席巻するベルガモの奇跡',
  it06: '永遠の都の熱狂的な声援を背に闘志あふれるサッカーを展開するローマの雄',
  it07: '洗練された戦術眼と鋭いカウンターで上位争いに食い込む首都の空色古豪',
  it08: '芸術の都にふさわしい攻撃的なスタイルと気品を兼ね備えるトスカーナの名門',
  it09: '緻密なビルドアップと現代的なプレス戦術で躍進を遂げる古都の知性派',
  it10: '気高い歴史と激しい肉弾戦を身上とし上位勢に牙をむくトリノの誇り高き古豪',
  it11: '国内最古級の伝統と熱狂的なスタンドを味方に戦う港町ジェノヴァの老舗',
  it12: '意欲的なクラブ運営と洗練されたパスサッカーで1部に根を下ろした北部の新鋭',
  it13: '独自の国際スカウティング網と屈強なフィジカルでタフに戦う北東部の実力派',
  it14: 'サルデーニャ島の誇りと粘り強いホーム戦でしぶとく勝ち点を稼ぐ島の雄',
  it15: '高いインテンシティと果敢な縦への速攻で強豪に挑むヴェネト州の曲者',
  it16: '栄光の時代を知る伝統と若手のスピードを武器に1部定着を目指すエミリアの古豪',
  it17: '潤沢な投資と大胆な戦術改革で新風を吹き込む湖畔の注目クラブ',
  it18: '南部の熱い声援とスピードあるウイング陣で残留戦線を戦い抜くプーリアの挑戦者',
  it19: '国内屈指の若手発掘・育成力を誇り堅実な戦術で生き残るトスカーナの育成名門',
  it20: '水の都の独自の美学と攻守にアグレッシブな姿勢で1部定着を狙う昇格組',

  // ===== ドイツ1部 (GER-D1) =====
  de01: '圧倒的な資金力と揺るぎない勝者の文化で国内を牽引し続けるバイエルンの絶対王者',
  de02: '洗練されたパスワークと高い戦術完成度で新時代の覇権を争うライン川沿いの強豪',
  de03: '欧州最大級の熱狂的スタンドと若手スター育成で世界に名を馳せるルール地方の名門',
  de04: '現代的なハイプレスとスピード重視の補強戦略で上位常連となった東部の新興強豪',
  de05: '華麗なコンビネーションと積極的な若手起用で復権を遂げた南西部の伝統クラブ',
  de06: '大舞台での爆発力とダイナミックな攻撃陣を擁する金融都市の熱狂的クラブ',
  de07: '強固な財政基盤とフィジカル豊かな戦力で欧州カップ戦圏を狙う北部の実力派',
  de08: '長期政権で培った揺るぎない結束と育成力で上位に定着した黒い森の模範クラブ',
  de09: '先進的なトレーニング設備とデータ活用で攻撃サッカーを展開する南西部の革新派',
  de10: '自由闊達な攻撃精神と熱い地元愛が息づく北部港湾都市の古豪',
  de11: 'かつての黄金時代を象徴する速攻の美学と熱い声援を誇る西部の伝統名門',
  de12: '圧倒的な団結力と堅守速攻の泥臭い戦いで奇跡の躍進を遂げた首都東部の雄',
  de13: '粘り強い球際と組織的な守備対応で1部の座を守り続けるバイエルンの堅実派',
  de14: '激しい前線プレスとタフな運動量でビッグクラブを翻弄するライン地方の曲者',
  de15: '小さな街の揺るぎない絆と徹底した規律で1部へ駆け上がった南部のシンデレラ',
  de16: '独自のカルチャーと熱いサポーターの団結力で1部に挑むハンブルクの異彩クラブ',
  de17: '北の港町から規律ある組織力とスピード攻撃で初のトップ舞台に挑む昇格組',
  de18: '熱気あふれる本拠地と泥臭い闘争心で残留争いを勝ち抜くルール地方の古豪',

  // ===== フランス1部 (FRA-D1) =====
  fr01: '世界屈指の資金力と圧倒的なタレント陣で国内を支配する花の都の絶対王者',
  fr02: '卓越した若手発掘力と鋭い攻撃サッカーで常に上位を争う地中海公国の名門',
  fr03: '国内随一の熱狂的サポーターと激しい闘争心を誇る地中海最大の港町クラブ',
  fr04: '緻密なスカウティングと強固な戦術規律で欧州常連の地位を築く北部の強豪',
  fr05: '黄金期の誇りと国内屈指の育成アカデミーを武器に復活を期すローヌの名門',
  fr06: '豊富な資金と才能あふれる若手育成で攻撃サッカーを展開するブルターニュの雄',
  fr07: '炭鉱の街の熱い団結と激しいインテンシティで強豪を飲み込む北部の熱血クラブ',
  fr08: '堅実な守備組織と野心的な強化で欧州カップ戦圏を狙うコートダジュールの雄',
  fr09: '堅牢なチームワークと大胆なサイド攻撃で一躍旋風を巻き起こした大西洋岸の伏兵',
  fr10: '華麗な歴史を背に若手タレントのスピードで勝負するシャンパーニュ地方の古豪',
  fr11: '熱心な地元ファンと若手中心の積極補強で躍進を図るアルザス地方の名門',
  fr12: 'データ分析を駆使した補強とアグレッシブな攻撃で独自の存在感を放つ南部の新鋭',
  fr13: 'かつてのリーグ制覇の記憶を胸にタフな守備と速攻で挑む南仏の曲者',
  fr14: '華麗なワンタッチパスの伝統と堅実な育成組織を受け継ぐ西部の名門クラブ',
  fr15: '名だたる育成実績と規律ある組織サッカーで1部定着を目指すブルゴーニュの老舗',
  fr16: 'フランス最古級の歴史と名門アカデミーを誇り若手の力で戦う港町の古豪',
  fr17: '結束力の高い守備ブロックと粘り強いカウンターで残留に挑む西部の堅実派',
  fr18: '国内屈指の優勝歴と緑の熱狂を誇り1部復活を果たした伝統の名門',

  // ===== スペイン2部 (ESP-D2) =====
  es_d2_01: '豊富な資金力と攻撃的な補強で1部即時復帰を至上命題とする南部の野心クラブ',
  es_d2_02: '歴史ある本拠地の熱い声援と組織力でトップ復帰を目指すアンダルシアの古豪',
  es_d2_03: '堅牢な守備と勝負強いカウンターで昇格戦線をリードする港町の闘将集団',
  es_d2_04: '丁寧なボール保持と整った設備を武器に1部返り咲きを狙う地中海沿岸の実力派',
  es_d2_05: 'バレンシアの誇りと経験豊富な戦力で上位争いを牽引する歴史あるクラブ',
  es_d2_06: '小さな工業都市の揺るぎない規律と激しいハイプレスで昇格を狙うバスクの雄',
  es_d2_07: '熱い伝統と大観衆の後押しを受け悲願の1部復帰へ燃えるアストゥリアスの古豪',
  es_d2_08: '優れた育成組織と攻撃的なスタイルで上位をうかがう北部港町の伝統クラブ',
  es_d2_09: '輝かしい1部時代の記憶を胸に再興の階段を駆け上がるカンタブリアの名門',
  es_d2_10: '国内屈指の伝統と巨大なファン層を背に名門復活を期すアラゴンの雄',
  es_d2_11: 'カナリア諸島の強いホームアドバンテージを武器に上位進出を狙う島の古豪',
  es_d2_12: '鉄壁の守備規律とホームでの驚異的な勝率で上位を脅かすカスティーリャの堅守軍団',
  es_d2_13: 'ピレネーの麓から徹底した組織力とセットプレーで粘り強く戦う北部の実力派',
  es_d2_14: '有望な若手レンタル勢の育成と機動力で毎年旋風を起こす育成巧者',
  es_d2_15: '攻撃への積極性と団結力で中位からの飛躍を狙うラ・マンチャの古豪',
  es_d2_16: '経験豊富なベテラン陣と勝負強い試合運びで生き残りを図る港湾都市の挑戦者',
  es_d2_17: '堅実な組織守備とハードワークで2部定着を築くガリシア北西部の実直派',
  es_d2_18: 'かつて国内を制した輝かしい歴史と大観衆を背に完全復活を狙う北西部の名門',
  es_d2_19: '欧州8強の記憶と太陽の街の情熱を力に変え再浮上を図る南部の人気クラブ',
  es_d2_20: '大胆な攻撃戦術とハイテンポなサッカーで2部に新風を吹き込む地中海沿岸の昇格組',
  es_d2_21: '歴史都市の熱いサポーターを味方に積極的な攻撃サッカーを展開するアンダルシアの古豪',
  es_d2_22: '靴職人の街の誇りと泥臭い闘争心で格上撃破に挑むバレンシア州の伏兵',

  // ===== イタリア2部 (ITA-D2) =====
  it_d2_01: '洗練された攻撃サッカーと確かな育成実績で1部即時復帰を狙うエミリアの実力派',
  it_d2_02: '栄光の歴史と大観衆の情熱を背に名門復活へ挑む港町ジェノヴァの青き古豪',
  it_d2_03: '潤沢な強化とバランスの取れた戦力で昇格争いの中心に立つロンバルディアの雄',
  it_d2_04: 'シチリア島の熱狂と国際資本の後押しで1部返り咲きを狙う南部の野心クラブ',
  it_d2_05: '歴史都市の誇りと攻撃的なプレス戦術で悲願の昇格へ迫るトスカーナの古豪',
  it_d2_06: '堅固な守備組織と激しい球際で上位戦線にしぶとく食らいつく港町の闘将軍団',
  it_d2_07: '積極的な若手起用と縦に速い攻撃で1部再挑戦を期すラツィオ南部の実力派',
  it_d2_08: '南イタリア屈指の熱いスタンドを背に1部復帰へ燃える港町の情熱クラブ',
  it_d2_09: '名選手を輩出してきた伝統と堅実な組織力で上位をうかがう北部の古豪',
  it_d2_10: '巨大なスタジアムと南部の熱い声援を力に変えて昇格を目指すプーリアの雄',
  it_d2_11: '安定したクラブ基盤と技巧的な中盤で着実に力をつけるエミリアの伝統クラブ',
  it_d2_12: '緻密なパスワークと南部の熱狂的な応援で上位を驚かせるカラブリアの快進撃軍団',
  it_d2_13: '優秀な育成部門と攻撃的なスタイルで復活の歩みを進めるロマーニャの古豪',
  it_d2_14: '粘り強い守備と一体感あるチームワークで2部に定着するエミリアの堅実派',
  it_d2_15: '小規模予算ながら卓越した組織力と規律で常に上位を脅かすヴェネトの模範クラブ',
  it_d2_16: '熱い地元愛と激しいフィジカル勝負で粘り強く勝ち点を奪う南部のタフ軍団',
  it_d2_17: 'アルプスの麓から鉄壁の守備規律と堅実経営で躍進する北端の異色クラブ',
  it_d2_18: '美しいボール保持と攻撃的ビルドアップで2部に旋風を起こすロンバルディアの技巧派',
  it_d2_19: 'ナポリ湾の熱気と果敢なハードワークで格上相手にも怯まず挑む南部の昇格組',
  it_d2_20: '大理石の街の結束力と組織的な守備陣で初の2部定着を狙うトスカーナの新鋭',

  // ===== ドイツ2部 (GER-D2) =====
  de_d2_01: '欧州王者の輝かしい歴史と巨大な本拠地を背に悲願の1部復帰を期す北部の名門',
  de_d2_02: '熱狂的な大観衆と優れた若手育成を武器に即時昇格を狙うライン川の大クラブ',
  de_d2_03: '圧倒的な会員数とルール地方の魂を背負い名門復活に挑む青い巨人',
  de_d2_04: '首都の誇りと生え抜き若手の勢いでトップ戦線返り咲きを目指すベルリンの古豪',
  de_d2_05: '緻密な戦術とスピード豊かな攻撃陣で昇格争いの常連となった西部の実力派',
  de_d2_06: '堅実なクラブ基盤とバランスの良い編成で1部復帰をうかがう北部の伝統クラブ',
  de_d2_07: '国内屈指の優勝歴を誇る古豪として若手主体の再建に挑むフランケンの名門',
  de_d2_08: '伝説のスタジアムの熱気と不屈の闘志で相手を圧倒する南西部の情熱クラブ',
  de_d2_09: '攻撃的なスタイルと勝負強いセットプレーで上位戦線に食い込む南西部の古豪',
  de_d2_10: '大胆な攻撃サッカーと確かな育成眼で常に上位を賑わす西部の知性派',
  de_d2_11: '団結力とフィジカルの強さを前面に押し出し1部返り咲きを狙うヘッセンの闘将軍団',
  de_d2_12: '堅実な経営と若手の積極起用で安定した強さを維持するバイエルンの古豪',
  de_d2_13: '恐れ知らずのポゼッションサッカーと熱い応援で異彩を放つ東部の伝統クラブ',
  de_d2_14: '小さな町から洗練された攻撃戦術で2部へ駆け上がった南西部の新星',
  de_d2_15: 'かつての国内王者の誇りと熱いスタンドの力で残留以上を目指す北部の老舗',
  de_d2_16: '歴史ある創設メンバーの矜持と勢いある攻撃で2部定着を狙う西部の昇格組',
  de_d2_17: '連続昇格の勢いと統率されたハードワークで台風の目となる南部の挑戦者',
  de_d2_18: '粘り強い守備ブロックと泥臭い球際勝負で2部残留を懸けるドナウ川沿いの伏兵',

  // ===== フランス2部 (FRA-D2) =====
  fr_d2_01: '名門アカデミーの育成力とスピード豊かな攻撃陣で1部復帰を狙う北東部の古豪',
  fr_d2_02: '洗練されたショートパスと攻撃的戦術で即時昇格を期すブルターニュの技巧派',
  fr_d2_03: '新資本と首都の潜在力を背景に念願の1部昇格へ向け強化を進めるパリの野心クラブ',
  fr_d2_04: '規律ある守備とコンパクトな戦術運用でトップ返り咲きを狙う中部の実力派',
  fr_d2_05: '小都市ながらカップ戦制覇の伝統と熱い結束を誇るブルターニュの曲者',
  fr_d2_06: '豊かな育成基盤と攻撃的な布陣で1部復帰の機会をうかがうノルマンディーの雄',
  fr_d2_07: '身体能力に優れた若手と鋭いカウンターで上位に迫る北部の堅実派',
  fr_d2_08: 'アルプスの麓から堅牢な守備陣と組織力で着実に勝ち点を積む南東部の実力派',
  fr_d2_09: 'コルシカ島の熱狂的な本拠地と激しい闘争心で相手を圧倒する島の古豪',
  fr_d2_10: '球際の強さと粘り強いホーム戦でしぶとく戦い抜くコルシカ島のタフ軍団',
  fr_d2_11: '徹底した組織守備とセットプレーの精度で上位を脅かす西部の実直なクラブ',
  fr_d2_12: '南西部のピレネーの麓で果敢な攻撃サッカーと若手育成を進める注目株',
  fr_d2_13: '高い運動量とアグレッシブなハイプレスで格上を翻弄する南部の伏兵',
  fr_d2_14: '湖畔の街の結束と規律あるハードワークで2部に定着したアルプス地方の新鋭',
  fr_d2_15: '現代的なビルドアップと果敢な攻守切替で急成長を遂げる北部港町の挑戦者',
  fr_d2_16: '国際ネットワークを生かした若手育成と技術重視の編成で再浮上を図る東部の古豪',
  fr_d2_17: 'パリ北郊の熱気と歴史あるカルチャーを背に2部定着へ挑む個性派クラブ',
  fr_d2_18: '地中海沿岸の小都市から一体感と不屈の闘志で2部の壁に挑む南部の昇格組'
};

function getClubCustomDescription(clubId, fallback = '') {
  if (clubId && CLUB_CUSTOM_DESCRIPTIONS[clubId]) {
    return CLUB_CUSTOM_DESCRIPTIONS[clubId];
  }
  return fallback;
}

function getCountryD1Definitions(countryCode = 'ENG') {
  const cc = String(countryCode || 'ENG').toUpperCase();
  if (cc === 'ESP') return SPAIN_CLUBS_DEFINITIONS;
  if (cc === 'ITA') return ITALY_CLUBS_DEFINITIONS;
  if (cc === 'GER') return GERMANY_CLUBS_DEFINITIONS;
  if (cc === 'FRA') return FRANCE_CLUBS_DEFINITIONS;
  return (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS)) ? CLUB_DEFINITIONS : [];
}

function getCountryD2Definitions(countryCode = 'ENG') {
  const cc = String(countryCode || 'ENG').toUpperCase();
  if (cc === 'ESP') return SPAIN_D2_CLUBS_DEFINITIONS;
  if (cc === 'ITA') return ITALY_D2_CLUBS_DEFINITIONS;
  if (cc === 'GER') return GERMANY_D2_CLUBS_DEFINITIONS;
  if (cc === 'FRA') return FRANCE_D2_CLUBS_DEFINITIONS;
  return CHAMPIONSHIP_CLUBS_DEFINITIONS;
}

if (typeof window !== 'undefined') {
  window.SPAIN_D2_CLUBS_DEFINITIONS = SPAIN_D2_CLUBS_DEFINITIONS;
  window.ITALY_D2_CLUBS_DEFINITIONS = ITALY_D2_CLUBS_DEFINITIONS;
  window.GERMANY_D2_CLUBS_DEFINITIONS = GERMANY_D2_CLUBS_DEFINITIONS;
  window.FRANCE_D2_CLUBS_DEFINITIONS = FRANCE_D2_CLUBS_DEFINITIONS;
  window.getCountryD1Definitions = getCountryD1Definitions;
  window.getCountryD2Definitions = getCountryD2Definitions;
}

function findEuropeanClubDefinitionById(clubId) {
  if (!clubId) return null;
  const allEuro = getEuropeanMajorClubDefinitions({ includeAll: true });
  return allEuro.find(c => c.id === clubId)
    || CHAMPIONSHIP_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || LEAGUE_ONE_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || LEAGUE_TWO_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || SPAIN_D2_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || ITALY_D2_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || GERMANY_D2_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || FRANCE_D2_CLUBS_DEFINITIONS.find(c => c.id === clubId)
    || null;
}

function getAllBigFiveClubs() {
  const p1Clubs = (typeof CLUB_DEFINITIONS !== 'undefined') ? CLUB_DEFINITIONS : (gameState.clubs || []);
  return [
    ...p1Clubs,
    ...CHAMPIONSHIP_CLUBS_DEFINITIONS,
    ...SPAIN_CLUBS_DEFINITIONS,
    ...ITALY_CLUBS_DEFINITIONS,
    ...GERMANY_CLUBS_DEFINITIONS,
    ...FRANCE_CLUBS_DEFINITIONS,
    ...OTHER_EURO_CLUBS_DEFINITIONS
  ];
}

// ==========================================
// 2. 高速ダイジェスト試合エンジン（simQuickMatch）
// ==========================================
function prepareClubLineupForQuickMatch(club, compCategory = 'league', matchContext = null) {
  if (!club || club.isPlayer) return;
  if (Array.isArray(club.players) && club.players.length >= 11 && typeof optimizeClubStarters === 'function') {
    const isBgLowerLeague = (compCategory === 'd2' || compCategory === 'd3' || compCategory === 'd4');
    if (isBgLowerLeague) {
      // プレイヤー不在の下部リーグ試合では、負傷・離脱や6節ごとのローテ時のみ再編成して計算負荷を大幅削減
      const starters = club.players.filter(p => p && p.isStarter && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
      const hasUnavailableStarter = starters.length < 11 || starters.some(p => (p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0);
      const playedNow = club.played || 0;
      const lastOpt = typeof club._lastQuickOptPlayed === 'number' ? club._lastQuickOptPlayed : -99;
      if (hasUnavailableStarter || (playedNow - lastOpt) >= 6) {
        optimizeClubStarters(club, compCategory, matchContext);
        club._lastQuickOptPlayed = playedNow;
      }
    } else {
      optimizeClubStarters(club, compCategory, matchContext);
    }
  }
  if (isForeignEuroClub(club) && Array.isArray(club.players) && club.players.length >= 11 && typeof applyForeignEuroMatchFatigueBaseline === 'function') {
    const starters = club.players.filter(p => p && p.isStarter && !p.isRetired);
    applyForeignEuroMatchFatigueBaseline(club, starters.length >= 11 ? starters.slice(0, 11) : club.players.slice(0, 11));
  }
}

/**
 * プレイヤー所属国（activeCountry）以外の欧州他国クラブかを判定する
 */
function isForeignEuroClub(club) {
  if (!club) return false;
  const activeCountry = typeof getActiveCountry === 'function'
    ? getActiveCountry()
    : ((typeof gameState !== 'undefined' && gameState && gameState.activeCountry) || 'ENG');
  const cid = String(club.id || '');
  const clubCountry = club.country || ((typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS) && CLUB_DEFINITIONS.some(c => c && c.id === cid)) ? 'ENG' : null);
  if (clubCountry) return clubCountry !== activeCountry;
  if (activeCountry === 'ENG') return /^[a-z]{2}\d+$/.test(cid);
  const prefixByCountry = { ESP: 'es', ITA: 'it', GER: 'de', FRA: 'fr' };
  const pfx = prefixByCountry[activeCountry];
  if (pfx) return !(cid.startsWith(pfx) && (new RegExp(`^${pfx}(\\d+|_d2_|_reg_)`).test(cid)));
  return /^[a-z]{2}\d+$/.test(cid);
}
if (typeof window !== 'undefined') {
  window.isForeignEuroClub = isForeignEuroClub;
}

/**
 * クラブの統一 basePower スケール（世界共通：ボス77-78 / Big5強豪73-76 / 上位68-72 / 中堅63-67 / 下位57-62）を返す
 * 旧セーブデータ由来の高スケール値（>=80）が残っている場合のみ安全フォールバック補正する
 */
function getCalibratedForeignClubPower(club) {
  if (!club) return 66;
  const raw = typeof club.basePower === 'number' ? club.basePower : (typeof club.ovr === 'number' ? club.ovr : 66);
  if (raw >= 80) {
    const cid = String(club.id || '');
    if (cid === 'es01' || cid === 'de01') return 78;
    if (cid === 'es02' || cid === 'fr01') return 77;
    const isBig5Foreign = /^(es|it|de|fr)\d/.test(cid);
    return Math.max(57, raw - (isBig5Foreign ? 10 : 11));
  }
  return Math.max(55, raw);
}
function getClubPowerTier(club) {
  const bp = club && typeof club.basePower === 'number' ? getCalibratedForeignClubPower(club) : 65;
  if (bp >= 77) return 'boss';
  if (bp >= 73) return 'big';
  if (bp >= 68) return 'upper';
  if (bp >= 63) return 'mid';
  return 'lower';
}
if (typeof window !== 'undefined') {
  window.getClubPowerTier = getClubPowerTier;
}
if (typeof window !== 'undefined') {
  window.getCalibratedForeignClubPower = getCalibratedForeignClubPower;
}

function getKnockoutRules(compType, roundKey = null, legNumber = null) {
  const ct = String(compType || '');
  const rk = roundKey ? String(roundKey) : '';
  const leg = (legNumber === 1 || legNumber === '1') ? 1 : ((legNumber === 2 || legNumber === '2') ? 2 : null);

  if (ct === 'preseasonCup' || ct === 'league') {
    return { isKnockout: false, isTwoLeg: false, legNumber: null, extraTime: false, penalties: false };
  }

  // 国内リーグ杯（L-CUP）: R1〜QF一発(延長なし・即PK) / SFは2レグ(2nd合計同点で延長→PK) / FINALは延長→PK
  if (ct === 'leagueCup') {
    if (rk === 'SF') {
      const isSecondOrFull = leg !== 1;
      return { isKnockout: true, isTwoLeg: true, legNumber: leg, extraTime: isSecondOrFull, penalties: isSecondOrFull };
    }
    if (rk === 'FINAL') {
      return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: true, penalties: true };
    }
    if (rk) {
      return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: false, penalties: true };
    }
    return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: false, penalties: true };
  }

  // 国内カップ戦（ENG: E-CUP / 他国: S-CUP 等）: 全ラウンド一発勝負・延長→PK
  if (ct === 'nationalCup') {
    return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: true, penalties: true };
  }

  // フットボール・トロフィー（EFT）: R1〜SFは延長なし即PK / FINALのみ延長→PK
  if (ct === 'leagueTrophy') {
    const isFinal = rk === 'FINAL';
    return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: isFinal, penalties: true };
  }

  // 欧州3大カップ（ECT/EPC/ECS）・PO: PO/R16/QF/SFは2レグ制、FINALのみ一発勝負
  if (ct === 'euroPlayoff' || ct === 'championsCup' || ct === 'europaCup' || ct === 'conferenceCup') {
    if (rk === 'FINAL') {
      return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: true, penalties: true };
    }
    const isTwoLeg = ct === 'euroPlayoff' || rk === 'PO' || rk === 'R16' || rk === 'QF' || rk === 'SF';
    const isSecondOrFull = !isTwoLeg || leg !== 1;
    return { isKnockout: true, isTwoLeg, legNumber: isTwoLeg ? leg : null, extraTime: isSecondOrFull, penalties: isSecondOrFull };
  }

  // 昇格プレーオフ（D2エリミネーターQFは一発勝負、SFはH&A2レグ、FINALは中立地一発勝負）
  if (ct === 'promotionPlayoff') {
    if (rk === 'SF') {
      const isSecondOrFull = leg !== 1;
      return { isKnockout: true, isTwoLeg: true, legNumber: leg, extraTime: isSecondOrFull, penalties: isSecondOrFull };
    }
    return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: true, penalties: true };
  }

  return { isKnockout: true, isTwoLeg: false, legNumber: null, extraTime: true, penalties: true };
}

function isTwoLegRound(compType, roundKey = null) {
  return Boolean(getKnockoutRules(compType, roundKey).isTwoLeg);
}

function getClubMatchPowerForSim(c) {
  if (c && Array.isArray(c.players) && c.players.length >= 11 && typeof getPlayerOverallRating === 'function') {
    const starters = c.players.filter(p => p && p.isStarter && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && (p.injuryWeeks || 0) === 0 && !p.onIntlDuty);
    const fallback = c.players.filter(p => p && p.isStarter && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty);
    const lineup = starters.length >= 11 ? starters.slice(0, 11) : (fallback.length >= 11 ? fallback.slice(0, 11) : c.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty).slice(0, 11));
    if (lineup.length > 0) {
      const avgOvr = Math.round(lineup.reduce((sum, p) => sum + getPlayerOverallRating(p), 0) / lineup.length);
      if (avgOvr > 0) return avgOvr;
    }
  }
  if (c && c.basePower) {
    const cid = String(c.id || '');
    const div = c.division || (cid.startsWith('l2_') ? 'd4' : (cid.startsWith('l1_') ? 'd3' : (cid.startsWith('c') ? 'd2' : null)));
    if (div === 'd4') return Math.max(38, c.basePower - 12);
    if (div === 'd3') return Math.max(46, c.basePower - 11);
    if (div === 'd2') return Math.max(54, c.basePower - 10);
    if (isForeignEuroClub(c)) return getCalibratedForeignClubPower(c) + 6;
    return c.basePower + 6;
  }
  if (typeof calcClubOvr === 'function') {
    const ovr = calcClubOvr(c);
    if (ovr > 0) return ovr;
  }
  if (c && c.targetRank) return 85 - (c.targetRank * 1.5);
  return 75;
}

function genPoissonGoals(lambda, maxGoals = 8) {
  let k = 0;
  let p = Math.exp(-lambda);
  let s = p;
  const u = Math.random();
  while (u > s && k < maxGoals) {
    k++;
    p *= lambda / k;
    s += p;
  }
  return k;
}

function simExtraTimeGoals(homeClub, awayClub, compCategory = 'domesticCup', isNeutral = false) {
  const homeBonus = isNeutral ? 0.5 : 1.3;
  const hp = getClubMatchPowerForSim(homeClub) + homeBonus;
  const ap = getClubMatchPowerForSim(awayClub);
  const diff = hp - ap;
  // 延長30分相当の期待値（やや守備的・疲労影響で90分比 約0.32〜0.34倍）
  const etHomeExp = Math.max(0.12, Math.min(1.6, (1.35 + diff * 0.06) * 0.34));
  const etAwayExp = Math.max(0.10, Math.min(1.5, (1.18 - diff * 0.06) * 0.34));
  return {
    etHomeGoals: genPoissonGoals(etHomeExp, 4),
    etAwayGoals: genPoissonGoals(etAwayExp, 4)
  };
}

function selectPkKickerPool(club) {
  const clubName = (club && club.name) || 'クラブ';
  if (!club || !Array.isArray(club.players) || club.players.length === 0) {
    return Array.from({ length: 11 }, (_, idx) => ({
      id: `${(club && club.id) || 'c'}_pk_${idx + 1}`,
      name: `${clubName} キッカー#${idx + 1}`,
      pos: 'FW',
      squadNumber: idx + 1,
      pkSkill: 72
    }));
  }
  const active = club.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty && (p.injuryWeeks || 0) === 0);
  const nonRetired = club.players.filter(p => p && !p.isRetired);
  if (nonRetired.length === 0) {
    return Array.from({ length: 11 }, (_, idx) => ({
      id: `${(club && club.id) || 'c'}_pk_${idx + 1}`,
      name: `${clubName} キッカー#${idx + 1}`,
      pos: 'FW',
      squadNumber: idx + 1,
      pkSkill: 70
    }));
  }
  const pool = active.length >= 5 ? active : nonRetired;
  const designatedPkId = club && club.roles && club.roles.pkKickerId ? String(club.roles.pkKickerId) : null;
  const scored = pool.map(p => {
    const pos = p.primaryPosition || p.assignedPos || p.pos || 'MF';
    const isGk = pos === 'GK';
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : (p.ovr || 70);
    const pAttrs = typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(p) : null;
    const atk = pAttrs ? (pAttrs.finishing * 0.65 + pAttrs.passing * 0.35) : ovr;
    const ment = p.mentality || (pAttrs ? pAttrs.stamina : ovr);
    const posBias = isGk ? -25 : ((pos === 'CF' || pos === 'ST' || pos === 'AM' || pos === 'LW' || pos === 'RW') ? 8 : (pos === 'CM' || pos === 'DM' || pos === 'LM' || pos === 'RM' ? 3 : -2));
    const isDesignated = designatedPkId && p.id && String(p.id) === designatedPkId;
    const pTraits = Array.isArray(p.traits) ? p.traits : [];
    const hasPkSpec = pTraits.includes('PKキッカー');
    const hasCalm = pTraits.includes('冷静沈着');
    const traitPkBonus = (hasPkSpec ? 8 : 0) + (hasCalm ? 4 : 0);
    return {
      id: p.id || `${club.id}_${p.name}`,
      name: p.name || '選手',
      pos,
      squadNumber: p.squadNumber || null,
      hasPkSpec,
      hasCalm,
      pkSkill: ovr * 0.55 + atk * 0.30 + ment * 0.15 + posBias + (isDesignated ? 3 : 0) + traitPkBonus,
      sortScore: (isDesignated ? 10000 : 0) + (hasPkSpec ? 25 : 0) + (hasCalm ? 8 : 0) + atk * 0.65 + ovr * 0.35 + posBias * 2
    };
  }).sort((a, b) => b.sortScore - a.sortScore);
  return scored.slice(0, Math.min(11, scored.length));
}

function getClubGkPkRating(club) {
  if (!club || !Array.isArray(club.players) || club.players.length === 0) {
    return getClubMatchPowerForSim(club);
  }
  const gks = club.players.filter(p => p && !p.isRetired && (p.primaryPosition || p.pos) === 'GK');
  const starterGk = gks.find(p => p.isStarter) || gks[0];
  if (!starterGk) return getClubMatchPowerForSim(club);
  const baseOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(starterGk) : (starterGk.ovr || 72);
  const gkTraits = Array.isArray(starterGk.traits) ? starterGk.traits : [];
  const gkTraitBonus = (gkTraits.includes('PKストッパー') ? 9 : 0) + (gkTraits.includes('守護神の反射神経') ? 4 : 0) + (gkTraits.includes('冷静沈着') ? 2 : 0);
  return baseOvr + gkTraitBonus;
}

function simulatePenaltyShootout(homeClub, awayClub) {
  const homeKickers = selectPkKickerPool(homeClub);
  const awayKickers = selectPkKickerPool(awayClub);
  const homeGkOvr = getClubGkPkRating(homeClub);
  const awayGkOvr = getClubGkPkRating(awayClub);

  let pkHome = 0;
  let pkAway = 0;
  let takenHome = 0;
  let takenAway = 0;
  const pkHistory = [];

  const pkModel = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL && MATCH_PATTERN_MODEL.pkModel)
    ? MATCH_PATTERN_MODEL.pkModel
    : null;
  const basePkRate = (pkModel && typeof pkModel.baseConversionRate === 'number') ? pkModel.baseConversionRate : 0.76;
  const savedShareOnMiss = (pkModel && typeof pkModel.savedShareWhenMissed === 'number') ? pkModel.savedShareWhenMissed : 0.68;

  const takeKick = (side, roundNum, kicker) => {
    const oppGkOvr = side === 'home' ? awayGkOvr : homeGkOvr;
    const skillDiff = (kicker.pkSkill - oppGkOvr) * 0.0035;
    const orderKey = String(Math.min(6, Math.max(1, roundNum)));
    const orderMult = (pkModel && pkModel.orderMult && typeof pkModel.orderMult[orderKey] === 'number')
      ? pkModel.orderMult[orderKey]
      : 1.0;

    // 決めたら勝ち／外したら負けのプレッシャー判定
    let pressureMult = 1.0;
    let pressureTag = roundNum >= 6 ? 'SUDDEN DEATH' : '';
    const myScore = side === 'home' ? pkHome : pkAway;
    const oppScore = side === 'home' ? pkAway : pkHome;
    const myTaken = side === 'home' ? takenHome : takenAway;
    const oppTaken = side === 'home' ? takenAway : takenHome;
    if (roundNum <= 5) {
      const oppRem = 5 - oppTaken;
      const myRemAfter = 5 - (myTaken + 1);
      if (myScore + 1 - oppScore > oppRem) {
        pressureMult = (pkModel && pkModel.decisiveWinMult) || 1.04;
        pressureTag = 'MATCH POINT';
      } else if (oppScore - myScore > myRemAfter) {
        pressureMult = (pkModel && pkModel.decisiveLoseMult) || 0.90;
        pressureTag = 'MUST SCORE';
      }
    } else if (side === 'away' && pkHome > pkAway) {
      pressureMult = (pkModel && pkModel.decisiveLoseMult) || 0.88;
      pressureTag = 'MUST SCORE';
    } else if (side === 'away' && pkHome < pkAway) {
      pressureMult = (pkModel && pkModel.decisiveWinMult) || 1.05;
      pressureTag = 'MATCH POINT';
    }

    const calmPressureMult = (kicker && kicker.hasCalm && pressureMult < 1.0) ? (1.0 - (1.0 - pressureMult) * 0.45) : pressureMult;
    const pkTraitRateAdd = (kicker && kicker.hasPkSpec ? 0.04 : 0) + (kicker && kicker.hasCalm ? 0.02 : 0);
    const successProb = Math.max(0.54, Math.min(0.92, (basePkRate + skillDiff + pkTraitRateAdd) * orderMult * calmPressureMult));
    const scored = Math.random() < successProb;
    const outcome = scored ? 'goal' : (Math.random() < savedShareOnMiss ? 'saved' : 'missed');

    // グラフィック演出用のコース＆GKダイブ方向（結果と整合）
    const dirs = ['left', 'center', 'right'];
    const aimX = Math.random() < 0.14 ? 'center' : (Math.random() < 0.5 ? 'left' : 'right');
    const aimY = Math.random() < 0.44 ? 'top' : 'bottom';
    let gkDive = 'center';
    let missType = null;
    if (scored) {
      const otherDirs = dirs.filter(d => d !== aimX);
      gkDive = Math.random() < 0.72
        ? otherDirs[Math.floor(Math.random() * otherDirs.length)]
        : aimX;
    } else if (outcome === 'saved') {
      gkDive = aimX;
    } else {
      gkDive = dirs[Math.floor(Math.random() * dirs.length)];
      const mr = Math.random();
      missType = mr < 0.36 ? 'bar' : (mr < 0.68 ? 'post' : 'wide');
    }

    if (side === 'home') {
      takenHome++;
      if (scored) pkHome++;
    } else {
      takenAway++;
      if (scored) pkAway++;
    }
    pkHistory.push({
      index: pkHistory.length + 1,
      round: roundNum,
      side,
      clubId: side === 'home' ? (homeClub && homeClub.id) : (awayClub && awayClub.id),
      kickerId: kicker.id,
      kickerName: kicker.name,
      kickerPos: kicker.pos,
      kickerNum: kicker.squadNumber,
      scored,
      outcome,
      aimX,
      aimY,
      gkDive,
      missType,
      pressureTag,
      pkHomeAfter: pkHome,
      pkAwayAfter: pkAway
    });
  };

  const isClinchedInBestOfFive = () => {
    const remHome = 5 - takenHome;
    const remAway = 5 - takenAway;
    if (pkHome - pkAway > remAway) return 'home';
    if (pkAway - pkHome > remHome) return 'away';
    return null;
  };

  let winnerSide = null;
  for (let r = 1; r <= 5 && !winnerSide; r++) {
    const hKicker = homeKickers[(r - 1) % homeKickers.length];
    takeKick('home', r, hKicker);
    winnerSide = isClinchedInBestOfFive();
    if (winnerSide) break;

    const aKicker = awayKickers[(r - 1) % awayKickers.length];
    takeKick('away', r, aKicker);
    winnerSide = isClinchedInBestOfFive();
  }

  let sdRound = 6;
  while (!winnerSide && sdRound <= 25) {
    const hKicker = homeKickers[(sdRound - 1) % homeKickers.length];
    const aKicker = awayKickers[(sdRound - 1) % awayKickers.length];
    takeKick('home', sdRound, hKicker);
    takeKick('away', sdRound, aKicker);
    if (pkHome !== pkAway) {
      winnerSide = pkHome > pkAway ? 'home' : 'away';
      break;
    }
    sdRound++;
  }

  if (!winnerSide) {
    // 極稀な25巡連続引き分け時の安全決着
    const hKicker = homeKickers[0];
    if (Math.random() < 0.5) {
      pkHome++;
      pkHistory.push({ index: pkHistory.length + 1, round: sdRound, side: 'home', clubId: homeClub && homeClub.id, kickerId: hKicker.id, kickerName: hKicker.name, kickerPos: hKicker.pos, kickerNum: hKicker.squadNumber, scored: true, outcome: 'goal', pkHomeAfter: pkHome, pkAwayAfter: pkAway });
      winnerSide = 'home';
    } else {
      const aKicker = awayKickers[0];
      pkAway++;
      pkHistory.push({ index: pkHistory.length + 1, round: sdRound, side: 'away', clubId: awayClub && awayClub.id, kickerId: aKicker.id, kickerName: aKicker.name, kickerPos: aKicker.pos, kickerNum: aKicker.squadNumber, scored: true, outcome: 'goal', pkHomeAfter: pkHome, pkAwayAfter: pkAway });
      winnerSide = 'away';
    }
  }

  const winnerClub = winnerSide === 'home' ? homeClub : awayClub;
  return {
    pkHome,
    pkAway,
    winnerSide,
    winnerId: winnerClub ? winnerClub.id : null,
    winnerClub,
    pkHistory
  };
}

function simQuickMatch(homeClub, awayClub, compCategory = 'league', isKnockout = false, matchContext = null) {
  prepareClubLineupForQuickMatch(homeClub, compCategory, matchContext);
  prepareClubLineupForQuickMatch(awayClub, compCategory, matchContext);

  const isPlayerInvolvedQuick = Boolean((homeClub && homeClub.isPlayer) || (awayClub && awayClub.isPlayer));
  if (isPlayerInvolvedQuick && typeof simulateMatch === 'function') {
    if (typeof ensureClubStartersForMatch === 'function') {
      ensureClubStartersForMatch(homeClub);
      ensureClubStartersForMatch(awayClub);
    }
    const homeHas11 = homeClub && Array.isArray(homeClub.players) && homeClub.players.filter(p => p && p.isStarter && !p.isRetired).length >= 11;
    const awayHas11 = awayClub && Array.isArray(awayClub.players) && awayClub.players.filter(p => p && p.isStarter && !p.isRetired).length >= 11;
    if (homeHas11 && awayHas11) {
      const fullRes = simulateMatch(homeClub, awayClub);
      return {
        homeScore: fullRes.homeScore,
        awayScore: fullRes.awayScore,
        homeRedCard: Boolean(fullRes.homeRedCard),
        awayRedCard: Boolean(fullRes.awayRedCard),
        homeRedMinute: fullRes.homeRedMinute || null,
        awayRedMinute: fullRes.awayRedMinute || null,
        _simResult: fullRes._simResult || null,
        homePossession: fullRes.homePossession,
        awayPossession: fullRes.awayPossession,
        homeShots: fullRes.homeShots,
        awayShots: fullRes.awayShots,
        homeOnTarget: fullRes.homeOnTarget,
        awayOnTarget: fullRes.awayOnTarget,
        homeXg: fullRes.homeXg,
        awayXg: fullRes.awayXg,
        homeTactic: fullRes.homeTactic,
        awayTactic: fullRes.awayTactic
      };
    }
  }

  const homeBonus = isKnockout ? 1.0 : 2.5;
  const hp = getClubMatchPowerForSim(homeClub) + homeBonus;
  const ap = getClubMatchPowerForSim(awayClub);
  const diff = hp - ap;

  let homeExp = 1.45 + (diff * 0.08);
  let awayExp = 1.15 - (diff * 0.08);
  homeExp = Math.max(0.2, Math.min(4.5, homeExp));
  awayExp = Math.max(0.2, Math.min(4.0, awayExp));

  // リーグ戦と同様に試合中レッドカード（10人戦の数的不利）をシミュレーション
  const homeRedCard = Math.random() < 0.025;
  const awayRedCard = Math.random() < 0.025;
  const homeRedMinute = homeRedCard ? (18 + Math.floor(Math.random() * 61)) : null;
  const awayRedMinute = awayRedCard ? (18 + Math.floor(Math.random() * 61)) : null;
  let simHp = hp;
  let simAp = ap;
  if (homeRedCard) {
    const remainRatio = Math.max(0.15, (90 - homeRedMinute) / 90);
    homeExp *= (1 - 0.35 * remainRatio);
    awayExp *= (1 + 0.28 * remainRatio);
    simHp -= 8 * remainRatio;
    simAp += 4 * remainRatio;
  }
  if (awayRedCard) {
    const remainRatio = Math.max(0.15, (90 - awayRedMinute) / 90);
    awayExp *= (1 - 0.35 * remainRatio);
    homeExp *= (1 + 0.28 * remainRatio);
    simAp -= 8 * remainRatio;
    simHp += 4 * remainRatio;
  }
  homeExp = Math.max(0.18, Math.min(4.5, homeExp));
  awayExp = Math.max(0.15, Math.min(4.0, awayExp));

  const isFastFwd = typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason;
  if (isPlayerInvolvedQuick && !isFastFwd && typeof SimPitchEngine !== 'undefined' && SimPitchEngine && typeof SimPitchEngine.simulateMatch === 'function') {
    const hTacQuick = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(homeClub && homeClub.tactic) : ((homeClub && homeClub.tactic) || 'possession');
    const aTacQuick = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(awayClub && awayClub.tactic) : ((awayClub && awayClub.tactic) || 'possession');
    const ovrPair = typeof computeCalibratedSimPitchOvrPair === 'function'
      ? computeCalibratedSimPitchOvrPair(homeExp, awayExp)
      : (() => {
          const hd = Math.max(-6.5, Math.min(6.5, Math.log(Math.max(0.15, homeExp) / Math.max(0.15, awayExp)) * 2.9));
          return {
            homeOvr: Math.max(65, Math.min(85, Math.round((75 + hd) * 100) / 100)),
            awayOvr: Math.max(65, Math.min(85, Math.round((75 - hd) * 100) / 100))
          };
        })();
    const pitchSim = SimPitchEngine.simulateMatch(
      { ovr: ovrPair.homeOvr, tactic: hTacQuick },
      { ovr: ovrPair.awayOvr, tactic: aTacQuick },
      { minutes: 90, seed: (Date.now() ^ Math.floor(Math.random() * 1000000)) >>> 0, recordFrames: !isFastFwd }
    );
    return {
      homeScore: pitchSim.homeGoals,
      awayScore: pitchSim.awayGoals,
      homeRedCard,
      awayRedCard,
      homeRedMinute,
      awayRedMinute,
      _simResult: isFastFwd ? null : pitchSim
    };
  }

  const homeScore = genPoissonGoals(homeExp, 8);
  const awayScore = genPoissonGoals(awayExp, 8);
  return { homeScore, awayScore, homeRedCard, awayRedCard, homeRedMinute, awayRedMinute };
}

function simKnockoutMatch(homeClub, awayClub, compCategory = 'domesticCup', options = {}) {
  const roundKey = options.roundKey || null;
  const legNumber = options.legNumber || null;
  const rules = getKnockoutRules(compCategory, roundKey, legNumber);
  const extraTimeEnabled = typeof options.extraTimeEnabled === 'boolean' ? options.extraTimeEnabled : rules.extraTime;
  const isNeutral = roundKey === 'FINAL' && compCategory !== 'preseasonCup';

  const result = simQuickMatch(homeClub, awayClub, compCategory, isNeutral, { roundKey });
  const ftHomeScore = result.homeScore;
  const ftAwayScore = result.awayScore;
  let homeScore = ftHomeScore;
  let awayScore = ftAwayScore;
  let etHomeGoals = 0;
  let etAwayGoals = 0;
  let isExtraTime = false;
  let pkHome = null;
  let pkAway = null;
  let pkHistory = [];
  let winner = null;

  const aggHomeBefore = Number(options.aggHomeBefore) || 0;
  const aggAwayBefore = Number(options.aggAwayBefore) || 0;

  if (legNumber === 1) {
    // 1stレグは90分で終了（引き分けあり・勝抜未確定）
    return {
      homeScore,
      awayScore,
      ftHomeScore,
      ftAwayScore,
      etHomeGoals: 0,
      etAwayGoals: 0,
      isExtraTime: false,
      hasExtraTimeRule: false,
      pkHome: null,
      pkAway: null,
      pkHistory: [],
      totalHome: homeScore,
      totalAway: awayScore,
      winnerId: null,
      winnerClub: null,
      _simResult: result._simResult || null
    };
  }

  let totalHome = aggHomeBefore + homeScore;
  let totalAway = aggAwayBefore + awayScore;

  if (totalHome === totalAway) {
    if (extraTimeEnabled) {
      const et = simExtraTimeGoals(homeClub, awayClub, compCategory, isNeutral);
      etHomeGoals = et.etHomeGoals;
      etAwayGoals = et.etAwayGoals;
      isExtraTime = true;
      homeScore = ftHomeScore + etHomeGoals;
      awayScore = ftAwayScore + etAwayGoals;
      totalHome += etHomeGoals;
      totalAway += etAwayGoals;
    }
    if (totalHome === totalAway && rules.penalties) {
      const pkRes = simulatePenaltyShootout(homeClub, awayClub);
      pkHome = pkRes.pkHome;
      pkAway = pkRes.pkAway;
      pkHistory = pkRes.pkHistory;
      winner = pkRes.winnerClub;
    }
  }

  if (!winner) {
    if (totalHome > totalAway) {
      winner = homeClub;
    } else if (totalAway > totalHome) {
      winner = awayClub;
    } else {
      winner = Math.random() < 0.5 ? homeClub : awayClub;
    }
  }

  return {
    homeScore,
    awayScore,
    ftHomeScore,
    ftAwayScore,
    etHomeGoals,
    etAwayGoals,
    isExtraTime,
    hasExtraTimeRule: extraTimeEnabled,
    pkHome,
    pkAway,
    pkHistory,
    totalHome,
    totalAway,
    winnerId: winner ? winner.id : null,
    winnerClub: winner,
    homeRedCard: Boolean(result.homeRedCard),
    awayRedCard: Boolean(result.awayRedCard),
    homeRedMinute: result.homeRedMinute || null,
    awayRedMinute: result.awayRedMinute || null,
    _simResult: result._simResult || null
  };
}

// ==========================================
// 3. コンペティション初期化
// ==========================================
function initSeasonCompetitions() {
  try {
    if (!gameState.competitions) {
      gameState.competitions = {};
    }
    const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
    initChampionshipLeague();
    if (activeCC === 'ENG') {
      initLeagueOne();
      initLeagueTwo();
    } else {
      delete gameState.competitions.leagueOne;
      delete gameState.competitions.leagueTwo;
      delete gameState.competitions.leagueTrophy;
    }
    initPreseasonCup();
    initDomesticCups();
    if (typeof ensureForeignLeaguesInitialized === 'function') {
      ensureForeignLeaguesInitialized(false);
    }
    initEuropeanCups36();
    injectCupMatchesIntoCalendar();
  } catch (err) {
    console.error('Error in initSeasonCompetitions:', err);
  }
}

/**
 * プレシーズン・フレンドリーコンペティション（ワールド・チャレンジ・トロフィー）
 * 7月中旬〜8月上旬に自クラブの実力に相応な海外クラブ中心の3チームと対戦する全3試合の親善大会
 */
function initPreseasonCup() {
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  if (!playerClub) return;

  const activeCountry = String(
    (typeof getActiveCountry === 'function' ? getActiveCountry() : ((typeof gameState !== 'undefined' && gameState && gameState.activeCountry) || playerClub.country || 'ENG'))
  ).toUpperCase();

  const invitedClubs = selectPreseasonCupInvites(playerClub, 3);
  if (invitedClubs.length < 3) return;

  const participants = [
    {
      id: playerClub.id,
      name: playerClub.name,
      shortName: playerClub.shortCode || playerClub.shortName || 'LON',
      shortCode: playerClub.shortCode || playerClub.shortName || 'LON',
      country: playerClub.country || activeCountry,
      primaryColor: playerClub.primaryColor,
      secondaryColor: playerClub.secondaryColor,
      pattern: playerClub.pattern,
      shape: playerClub.shape,
      emblem: playerClub.emblem,
      isPlayer: true,
      avgOvr: playerClub.avgOvr || 78
    },
    ...invitedClubs
  ];

  // プレイヤーの3試合対戦カード（Match 1, Match 2, Match 3）＋ 同節招待クラブ同士の裏カード
  const matches = [
    {
      round: 1,
      roundName: 'グループ第1戦',
      homeId: playerClub.id,
      awayId: invitedClubs[0].id,
      otherHomeId: invitedClubs[1].id,
      otherAwayId: invitedClubs[2].id,
      homeClub: participants[0],
      awayClub: invitedClubs[0],
      otherHomeClub: invitedClubs[1],
      otherAwayClub: invitedClubs[2],
      played: false,
      homeScore: null,
      awayScore: null
    },
    {
      round: 2,
      roundName: 'グループ第2戦',
      homeId: invitedClubs[1].id,
      awayId: playerClub.id,
      otherHomeId: invitedClubs[0].id,
      otherAwayId: invitedClubs[2].id,
      homeClub: invitedClubs[1],
      awayClub: participants[0],
      otherHomeClub: invitedClubs[0],
      otherAwayClub: invitedClubs[2],
      played: false,
      homeScore: null,
      awayScore: null
    },
    {
      round: 3,
      roundName: 'トロフィー決定戦',
      homeId: playerClub.id,
      awayId: invitedClubs[2].id,
      otherHomeId: invitedClubs[0].id,
      otherAwayId: invitedClubs[1].id,
      homeClub: participants[0],
      awayClub: invitedClubs[2],
      otherHomeClub: invitedClubs[0],
      otherAwayClub: invitedClubs[1],
      played: false,
      homeScore: null,
      awayScore: null
    }
  ];

  gameState.competitions.preseasonCup = {
    name: 'ワールド・チャレンジ・トロフィー',
    shortName: 'WCT',
    shortCode: 'WCT',
    type: 'preseasonCup',
    participants,
    matches,
    currentRound: 1,
    completed: false
  };
}

/**
 * WCT招待クラブを「自クラブ絶対除外・海外クラブ最優先・実力相応・国分散」で選出する
 */
function selectPreseasonCupInvites(playerClub, count = 3, extraExcludeIds = null, extraExcludeNames = null) {
  if (!playerClub || count <= 0) return [];

  const activeCountry = String(
    (typeof getActiveCountry === 'function' ? getActiveCountry() : ((typeof gameState !== 'undefined' && gameState && gameState.activeCountry) || playerClub.country || 'ENG'))
  ).toUpperCase();

  const normName = (n) => String(n || '').replace(/\s+/g, '').trim().toLowerCase();
  const excludedIds = new Set([playerClub.id]);
  const excludedNames = new Set([normName(playerClub.name)]);
  if (extraExcludeIds) {
    extraExcludeIds.forEach(id => { if (id) excludedIds.add(id); });
  }
  if (extraExcludeNames) {
    extraExcludeNames.forEach(nm => { if (nm) excludedNames.add(normName(nm)); });
  }

  const estimateClubPowerScale = (club, divHint = 'd1') => {
    if (!club) return 65;
    const cid = String(club.id || '');
    const players = Array.isArray(club.players) ? club.players.filter(p => p && !p.isRetired) : [];
    if (players.length >= 11) {
      let starterAvg = null;
      if (typeof getClubStarterAvgOvrSafe === 'function') {
        starterAvg = getClubStarterAvgOvrSafe(club);
      } else if (typeof getPlayerOverallRating === 'function') {
        const starters = players.filter(p => p.isStarter);
        const pool = starters.length >= 11
          ? starters.slice(0, 11)
          : [...players].sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a)).slice(0, 11);
        starterAvg = pool.reduce((s, p) => s + getPlayerOverallRating(p), 0) / Math.max(1, pool.length);
      }
      if (typeof starterAvg === 'number' && !Number.isNaN(starterAvg) && starterAvg > 0) {
        return Math.max(38, Math.min(82, starterAvg - 4));
      }
    }
    if (divHint === 'd4' || cid.startsWith('l2_')) {
      return Math.max(36, (typeof club.basePower === 'number' ? club.basePower : 53) - 14);
    }
    if (divHint === 'd3' || cid.startsWith('l1_')) {
      return Math.max(43, (typeof club.basePower === 'number' ? club.basePower : 61) - 14);
    }
    if (divHint === 'd2') {
      const bp = typeof club.basePower === 'number' ? club.basePower : 54;
      return (/^c\d+$/.test(cid) || bp >= 64) ? Math.max(49, bp - 14) : Math.max(48, bp);
    }
    if (typeof club.basePower === 'number') {
      return typeof getCalibratedForeignClubPower === 'function' ? getCalibratedForeignClubPower(club) : club.basePower;
    }
    if (typeof club.avgOvr === 'number' && club.avgOvr > 0) {
      return Math.max(40, Math.min(82, club.avgOvr - 4));
    }
    return 66;
  };

  const playerDiv = (typeof getPlayerDivision === 'function' ? getPlayerDivision() : ((typeof gameState !== 'undefined' && gameState && gameState.playerDivision) || playerClub.division || 'd1'));
  const playerPower = estimateClubPowerScale(playerClub, playerDiv);

  // 1. 海外クラブ総合プールを構築（他国1部＋欧州その他リーグ＋他国2部以下）
  const foreignRaw = [];
  const pushWithMeta = (list, divKey, fallbackCountry = null) => {
    if (!Array.isArray(list)) return;
    for (const c of list) {
      if (!c || !c.id) continue;
      const cc = String(c.country || fallbackCountry || '').toUpperCase();
      foreignRaw.push({ ...c, country: cc || c.country, _wctDiv: divKey });
    }
  };

  if (typeof getEuropeanMajorClubDefinitions === 'function') {
    pushWithMeta(getEuropeanMajorClubDefinitions({ countryCode: activeCountry }), 'd1');
  }
  if (activeCountry !== 'ENG') {
    pushWithMeta(CHAMPIONSHIP_CLUBS_DEFINITIONS, 'd2', 'ENG');
    pushWithMeta(LEAGUE_ONE_CLUBS_DEFINITIONS, 'd3', 'ENG');
    pushWithMeta(LEAGUE_TWO_CLUBS_DEFINITIONS, 'd4', 'ENG');
  }
  if (activeCountry !== 'ESP') pushWithMeta(SPAIN_D2_CLUBS_DEFINITIONS, 'd2', 'ESP');
  if (activeCountry !== 'ITA') pushWithMeta(ITALY_D2_CLUBS_DEFINITIONS, 'd2', 'ITA');
  if (activeCountry !== 'GER') pushWithMeta(GERMANY_D2_CLUBS_DEFINITIONS, 'd2', 'GER');
  if (activeCountry !== 'FRA') pushWithMeta(FRANCE_D2_CLUBS_DEFINITIONS, 'd2', 'FRA');

  const dedupeAndScore = (rawList, requireForeign) => {
    const seenIds = new Set();
    const seenNames = new Set();
    const out = [];
    for (const c of rawList) {
      if (!c || !c.id || c.isPlayer) continue;
      if (excludedIds.has(c.id)) continue;
      const nm = normName(c.name);
      if (nm && excludedNames.has(nm)) continue;
      if (seenIds.has(c.id) || (nm && seenNames.has(nm))) continue;
      const cc = String(c.country || '').toUpperCase();
      if (requireForeign && cc && cc === activeCountry) continue;
      const existing = (typeof getClubById === 'function') ? getClubById(c.id) : null;
      if (existing && existing.isPlayer) continue;
      const power = estimateClubPowerScale(existing && Array.isArray(existing.players) && existing.players.length >= 11 ? existing : c, c._wctDiv || 'd1');
      seenIds.add(c.id);
      if (nm) seenNames.add(nm);
      out.push({
        raw: c,
        country: cc || 'EUR',
        divKey: c._wctDiv || 'd1',
        power,
        diff: Math.abs(power - playerPower)
      });
    }
    return out;
  };

  const shuffleList = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // 実力相応のレンジ（段階的拡大）から、できるだけ異なる国のクラブを選出
  const pickDiverseFromPool = (pool, needCount, pickedSoFar) => {
    if (needCount <= 0 || pool.length === 0) return [];
    const tolerances = [4, 6, 9, 13, 18, 999];
    let scoped = [];
    for (const tol of tolerances) {
      const inBand = pool.filter(item => item.diff <= tol);
      // 近い帯で十分なバリエーション（6チーム以上、または終盤レンジで必要数以上）が揃えば採用
      if (inBand.length >= Math.max(needCount, tol <= 9 ? 6 : needCount)) {
        scoped = inBand;
        break;
      }
      if (inBand.length >= needCount && scoped.length < needCount) {
        scoped = inBand;
      }
    }
    if (scoped.length < needCount) {
      scoped = [...pool].sort((a, b) => a.diff - b.diff).slice(0, Math.max(needCount * 2, needCount));
    }

    const usedCountries = new Set(pickedSoFar.map(x => String(x.country || '').toUpperCase()).filter(Boolean));
    const shuffled = shuffleList(scoped);
    const chosen = [];
    const chosenIds = new Set();

    // 1周目: まだ選ばれていない国のクラブを優先して国際色を高める
    for (const item of shuffled) {
      if (chosen.length >= needCount) break;
      if (chosenIds.has(item.raw.id)) continue;
      if (item.country && usedCountries.has(item.country)) continue;
      chosen.push(item);
      chosenIds.add(item.raw.id);
      if (item.country) usedCountries.add(item.country);
    }
    // 2周目: 不足分を実力差の近い順＋ランダムから補完
    if (chosen.length < needCount) {
      const rest = shuffled.filter(item => !chosenIds.has(item.raw.id)).sort((a, b) => a.diff - b.diff);
      for (const item of rest) {
        if (chosen.length >= needCount) break;
        chosen.push(item);
        chosenIds.add(item.raw.id);
      }
    }
    return chosen;
  };

  const foreignPool = dedupeAndScore(foreignRaw, true);
  const pickedEntries = pickDiverseFromPool(foreignPool, count, []);

  // 万一海外プールのみで不足した場合のみ、国内他クラブから実力相応の相手を補完
  if (pickedEntries.length < count) {
    const domesticRaw = [];
    if (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.clubs)) {
      pushWithMeta(gameState.clubs, 'd1', activeCountry);
    }
    const d2Live = (typeof gameState !== 'undefined' && gameState && gameState.competitions && gameState.competitions.championship && Array.isArray(gameState.competitions.championship.clubs))
      ? gameState.competitions.championship.clubs
      : (typeof getCountryD2Definitions === 'function' ? getCountryD2Definitions(activeCountry) : CHAMPIONSHIP_CLUBS_DEFINITIONS);
    pushWithMeta(d2Live, 'd2', activeCountry);
    const alreadyIds = new Set(pickedEntries.map(e => e.raw.id));
    const domesticPool = dedupeAndScore(domesticRaw, false).filter(e => !alreadyIds.has(e.raw.id));
    pickedEntries.push(...pickDiverseFromPool(domesticPool, count - pickedEntries.length, pickedEntries));
  }

  return pickedEntries.slice(0, count).map(entry => {
    const c = entry.raw;
    const divKey = entry.divKey || 'd1';
    const existing = (c && c.id && typeof getClubById === 'function') ? getClubById(c.id) : null;
    const baseClub = (existing && !existing.isPlayer && Array.isArray(existing.players) && existing.players.length >= 11)
      ? existing
      : ((Array.isArray(c.players) && c.players.length >= 11)
        ? c
        : { ...c, division: c.division || divKey, isPlayer: false, avgOvr: c.basePower || Math.round(entry.power) });
    delete baseClub._wctDiv;
    if ((!Array.isArray(baseClub.players) || baseClub.players.length < 11) && typeof ensurePlayableClubStructure === 'function') {
      ensurePlayableClubStructure(baseClub, divKey);
    }
    if (Array.isArray(baseClub.players) && baseClub.players.length > 11 && !baseClub.players.some(p => p && !p.isStarter && p.isBench === true) && typeof optimizeClubBench === 'function') {
      optimizeClubBench(baseClub, 'preseasonCup');
    }
    return baseClub;
  });
}

/**
 * 既存セーブでWCT招待枠に自クラブ自身（homeId === awayId）が混入していた場合に海外の相応クラブへ自動修復する
 */
function repairPreseasonCupInvalidMatches() {
  if (typeof gameState === 'undefined' || !gameState || !gameState.competitions || !gameState.competitions.preseasonCup) return false;
  const comp = gameState.competitions.preseasonCup;
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  if (!playerClub || !Array.isArray(comp.participants) || !Array.isArray(comp.matches)) return false;

  const normName = (n) => String(n || '').replace(/\s+/g, '').trim().toLowerCase();
  const playerNameNorm = normName(playerClub.name);
  const isSameAsPlayer = (c, cid) => Boolean(
    (cid && cid === playerClub.id)
    || (c && (c.id === playerClub.id || normName(c.name) === playerNameNorm))
  );

  // participants[1..3] の中に自クラブと重複する枠があるか、または未消化試合に自クラブ同士のカードがあるか検査
  const invalidInviteIndices = [];
  for (let i = 1; i < comp.participants.length; i++) {
    const p = comp.participants[i];
    if (!p || isSameAsPlayer(p, p.id)) invalidInviteIndices.push(i);
  }
  const hasSelfMatch = comp.matches.some(m => m && !m.played && (
    m.homeId === m.awayId
    || (isSameAsPlayer(m.homeClub, m.homeId) && isSameAsPlayer(m.awayClub, m.awayId))
  ));
  if (invalidInviteIndices.length === 0 && !hasSelfMatch) return false;

  const usedIds = new Set([playerClub.id]);
  const usedNames = new Set([playerClub.name]);
  comp.participants.forEach((p, idx) => {
    if (idx >= 1 && p && !isSameAsPlayer(p, p.id)) {
      if (p.id) usedIds.add(p.id);
      if (p.name) usedNames.add(p.name);
    }
  });

  // 無効な招待枠を新しい海外クラブへ差し替え
  const replacedBySlot = new Map();
  for (const idx of invalidInviteIndices) {
    const [replacement] = selectPreseasonCupInvites(playerClub, 1, usedIds, usedNames);
    if (!replacement) continue;
    comp.participants[idx] = replacement;
    replacedBySlot.set(idx, replacement);
    if (replacement.id) usedIds.add(replacement.id);
    if (replacement.name) usedNames.add(replacement.name);
  }

  // 未消化試合で自クラブと重複している相手を差し替えクラブへ更新
  const invites = comp.participants.slice(1).filter(Boolean);
  comp.matches.forEach((m) => {
    if (!m || m.played) return;
    const rIdx = Math.max(0, Math.min(invites.length - 1, (m.round || 1) - 1));
    const expectedInvite = invites[rIdx] || Array.from(replacedBySlot.values())[0];
    if (!expectedInvite) return;
    const selfVsSelf = m.homeId === m.awayId || (isSameAsPlayer(m.homeClub, m.homeId) && isSameAsPlayer(m.awayClub, m.awayId));
    if (selfVsSelf) {
      if (m.round === 2) {
        m.homeId = expectedInvite.id;
        m.homeClub = expectedInvite;
        m.awayId = playerClub.id;
        m.awayClub = comp.participants[0] || playerClub;
      } else {
        m.homeId = playerClub.id;
        m.homeClub = comp.participants[0] || playerClub;
        m.awayId = expectedInvite.id;
        m.awayClub = expectedInvite;
      }
    }
    // 裏カードの自クラブ混入も整合修復
    if (invites.length >= 3) {
      const others = invites.filter(c => c && c.id !== expectedInvite.id);
      if (others.length >= 2 && (isSameAsPlayer(m.otherHomeClub, m.otherHomeId) || isSameAsPlayer(m.otherAwayClub, m.otherAwayId) || m.otherHomeId === m.otherAwayId)) {
        m.otherHomeId = others[0].id;
        m.otherHomeClub = others[0];
        m.otherAwayId = others[1].id;
        m.otherAwayClub = others[1];
      }
    }
  });
  return true;
}
if (typeof window !== 'undefined') {
  window.selectPreseasonCupInvites = selectPreseasonCupInvites;
  window.repairPreseasonCupInvalidMatches = repairPreseasonCupInvalidMatches;
}

// 下部リーグ（ENG-D2 / D3 / D4・各国2部）汎用初期化：全ディビジョンを初回からフルスカッドで統一生成
function initLowerDivisionLeague(divKey, compKey, defs, name, shortName, fullRosterOverride = null) {
  const playerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : (gameState.playerDivision || 'd1');
  const shouldFullRoster = fullRosterOverride !== null ? Boolean(fullRosterOverride) : true;

  const activeCCForLower = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const initLightClubFields = (c) => {
    const rawTeamOvr = typeof c.basePower === 'number' ? c.basePower : (divKey === 'd4' ? 53 : (divKey === 'd3' ? 61 : 68));
    const clubCC = c.country || activeCCForLower;
    const econ = typeof estimateCountryClubInitialEconomy === 'function'
      ? estimateCountryClubInitialEconomy(clubCC, divKey, rawTeamOvr)
      : null;
    if (typeof c.funds !== 'number') {
      c.funds = econ ? econ.initialFunds : 20000;
    }
    if (typeof c.supporters !== 'number') {
      c.supporters = econ ? econ.supporters : 10500;
    }
    if (typeof c.boardConfidence !== 'number') c.boardConfidence = 75;
    return c;
  };
  if (!gameState.competitions[compKey]) {
    gameState.competitions[compKey] = {
      name, shortName, currentWeek: 0,
      clubs: defs.map(c => {
        const clubObj = initLightClubFields({ ...c, division: divKey, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0 });
        return shouldFullRoster ? ensurePlayableClubStructure(clubObj, divKey) : clubObj;
      })
    };
  } else {
    gameState.competitions[compKey].currentWeek = 0;
    gameState.competitions[compKey].clubs.forEach(c => {
      c.division = divKey; c.played = 0; c.won = 0; c.drawn = 0; c.lost = 0; c.gf = 0; c.ga = 0; c.gd = 0; c.pts = 0; c.seasonTeamStats = {};
      initLightClubFields(c);
      if (shouldFullRoster || (Array.isArray(c.players) && c.players.length >= 11)) ensurePlayableClubStructure(c, divKey);
    });
  }
  const compClubs = gameState.competitions[compKey].clubs;
  const clubIdSet = new Set(compClubs.map(c => c && c.id));
  const canReusePlayerSchedule = (divKey === playerDiv) && Array.isArray(gameState.schedule) && gameState.schedule.length > 0
    && Array.isArray(gameState.schedule[0]) && gameState.schedule[0].length > 0
    && gameState.schedule[0].every(m => m && clubIdSet.has(m.homeId) && clubIdSet.has(m.awayId));
  if (canReusePlayerSchedule) {
    gameState.competitions[compKey].schedule = gameState.schedule;
  } else if (typeof generateSeasonSchedule === 'function') {
    gameState.competitions[compKey].schedule = generateSeasonSchedule(compClubs);
  }
}

// 2部リーグ（欧州5大リーグ共通初期化）
function initChampionshipLeague(fullRosterOverride = null) {
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  if (activeCC !== 'ENG') {
    const cfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
    const cName = cfg ? cfg.name : activeCC;
    const d2Defs = getCountryD2Definitions(activeCC);
    initLowerDivisionLeague('d2', 'championship', d2Defs, `${cName}・セカンドディビジョン`, `${activeCC}-D2`, fullRosterOverride);
    return;
  }
  initLowerDivisionLeague('d2', 'championship', CHAMPIONSHIP_CLUBS_DEFINITIONS, 'イングランド・セカンドディビジョン', 'ENG-D2', fullRosterOverride);
}

// 3部リーグ（イングランド・サードディビジョン）
function initLeagueOne(fullRosterOverride = null) {
  initLowerDivisionLeague('d3', 'leagueOne', LEAGUE_ONE_CLUBS_DEFINITIONS, 'イングランド・サードディビジョン', 'ENG-D3', fullRosterOverride);
}

// 4部リーグ（イングランド・フォースディビジョン）
function initLeagueTwo(fullRosterOverride = null) {
  initLowerDivisionLeague('d4', 'leagueTwo', LEAGUE_TWO_CLUBS_DEFINITIONS, 'イングランド・フォースディビジョン', 'ENG-D4', fullRosterOverride);
}

function advanceLowerDivisionWeek(compKey, divKey) {
  const comp = gameState.competitions && gameState.competitions[compKey];
  if (!comp || !Array.isArray(comp.clubs) || comp.clubs.length < 2) return;

  if (!Array.isArray(comp.schedule) || comp.schedule.length === 0) {
    if (typeof generateSeasonSchedule === 'function') {
      comp.schedule = generateSeasonSchedule(comp.clubs);
    }
  }

  const weekIdx = typeof comp.currentWeek === 'number'
    ? comp.currentWeek
    : (comp.clubs[0] ? (comp.clubs[0].played || 0) : 0);
  if (!Array.isArray(comp.schedule) || weekIdx >= comp.schedule.length) return;

  const weekMatches = comp.schedule[weekIdx];
  if (!Array.isArray(weekMatches)) return;
  if (typeof snapshotLeaguePrevRanks === 'function') {
    snapshotLeaguePrevRanks(comp.clubs);
  }
  comp.currentWeek = weekIdx + 1;

  const meta = typeof getDivisionMeta === 'function' ? getDivisionMeta(divKey) : null;
  const gateUnit = meta ? meta.gateUnit : 0.055;
  const awayTvFee = meta ? meta.awayTvFee : 450;
  const defaultSup = meta ? meta.defaultSupporters : 14000;
  const supGain = divKey === 'd4' ? 20 : (divKey === 'd3' ? 35 : 60);
  const supLoss = divKey === 'd4' ? -8 : (divKey === 'd3' ? -15 : -25);

  const clubById = new Map();
  for (const c of comp.clubs) {
    if (c && c.id) clubById.set(c.id, c);
  }

  for (const m of weekMatches) {
    if (!m || m.played) continue;
    const h = clubById.get(m.homeId) || m.homeClub;
    const a = clubById.get(m.awayId) || m.awayClub;
    if (!h || !a) continue;

    const res = simQuickMatch(h, a, divKey);
    m.homeScore = res.homeScore;
    m.awayScore = res.awayScore;
    m.played = true;

    if (typeof h.funds === 'number') {
      const homeGate = Math.round(((h.supporters || defaultSup) * gateUnit) / 10) * 10;
      h.funds = h.funds + homeGate;
    }
    if (typeof a.funds === 'number') {
      a.funds = a.funds + awayTvFee;
    }

    h.played++;
    a.played++;
    h.gf += res.homeScore;
    h.ga += res.awayScore;
    a.gf += res.awayScore;
    a.ga += res.homeScore;
    h.gd = h.gf - h.ga;
    a.gd = a.gf - a.ga;

    const pushFormLower = (clubObj, ch) => {
      if (!Array.isArray(clubObj.recentForm)) clubObj.recentForm = [];
      clubObj.recentForm.push(ch);
      if (clubObj.recentForm.length > 5) clubObj.recentForm.shift();
    };
    if (res.homeScore > res.awayScore) {
      h.won++;
      h.pts += 3;
      a.lost++;
      pushFormLower(h, 'W');
      pushFormLower(a, 'L');
      if (typeof adjustClubSupporters === 'function' && typeof h.supporters === 'number') {
        adjustClubSupporters(h, supGain);
      }
      if (typeof adjustClubSupporters === 'function' && typeof a.supporters === 'number') {
        adjustClubSupporters(a, supLoss);
      }
    } else if (res.homeScore < res.awayScore) {
      a.won++;
      a.pts += 3;
      h.lost++;
      pushFormLower(h, 'L');
      pushFormLower(a, 'W');
      if (typeof adjustClubSupporters === 'function' && typeof a.supporters === 'number') {
        adjustClubSupporters(a, supGain);
      }
      if (typeof adjustClubSupporters === 'function' && typeof h.supporters === 'number') {
        adjustClubSupporters(h, supLoss);
      }
    } else {
      h.drawn++;
      a.drawn++;
      h.pts += 1;
      a.pts += 1;
      pushFormLower(h, 'D');
      pushFormLower(a, 'D');
    }

    if (typeof simulateAndRecordQuickMatchPlayerStats === 'function' && Array.isArray(h.players) && h.players.length >= 11 && Array.isArray(a.players) && a.players.length >= 11) {
      const quickStatRes = simulateAndRecordQuickMatchPlayerStats(divKey, h, a, res.homeScore, res.awayScore, {
        recordOfficial: true,
        week: comp.currentWeek,
        homePossession: res.homePossession,
        simResult: res._simResult || null
      });
      if (typeof recordMatchTeamStatsForClubs === 'function') {
        recordMatchTeamStatsForClubs(divKey, h, a, {
          week: comp.currentWeek,
          compKey: divKey,
          homeScore: res.homeScore,
          awayScore: res.awayScore,
          ...((quickStatRes && quickStatRes.dStats) || {}),
          homeScorers: (quickStatRes && quickStatRes.homeScorers) || [],
          awayScorers: (quickStatRes && quickStatRes.awayScorers) || [],
          yellowCardEvents: (quickStatRes && quickStatRes.yellowCardEvents) || [],
          redCardEvents: (quickStatRes && quickStatRes.redCardEvents) || [],
          _simResult: res._simResult || null
        });
      }
    }
  }
}

function advanceChampionshipWeek() {
  advanceLowerDivisionWeek('championship', 'd2');
}

function advanceLeagueOneWeek() {
  advanceLowerDivisionWeek('leagueOne', 'd3');
}

function advanceLeagueTwoWeek() {
  advanceLowerDivisionWeek('leagueTwo', 'd4');
}

/**
 * 同国内の全ディビジョン（ENG: d1〜d4 / 他国: d1〜d2）の正規試合日オフセット配列を算出・保持する
 */
function ensureDivisionMatchdayOffsets(forceRebuild = false) {
  if (typeof gameState === 'undefined' || !gameState) return null;
  if (typeof planSeasonSlots !== 'function') return null;

  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const seasonYear = (Array.isArray(gameState.calendar) && gameState.calendar[0] && typeof gameState.calendar[0].year === 'number')
    ? gameState.calendar[0].year
    : (2025 + (gameState.season || 1));
  const meta = gameState._divisionMatchdayOffsetsMeta;
  if (!forceRebuild && gameState.divisionMatchdayOffsets && meta && meta.seasonYear === seasonYear && meta.countryCode === activeCC) {
    return gameState.divisionMatchdayOffsets;
  }

  const divKeys = activeCC === 'ENG' ? ['d1', 'd2', 'd3', 'd4'] : ['d1', 'd2'];
  const offsetsMap = {};
  for (const dk of divKeys) {
    const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(dk, activeCC) : null;
    const fallbackRounds = dk === 'd1' ? 38 : 46;
    let totalRounds = (divMeta && (divMeta.totalRounds || divMeta.rounds)) || fallbackRounds;
    if (dk === 'd1' && Array.isArray(gameState.clubs) && gameState.clubs.length >= 2) {
      totalRounds = (gameState.clubs.length - 1) * 2;
    } else if (dk !== 'd1' && gameState.competitions) {
      const compKey = dk === 'd2' ? 'championship' : (dk === 'd3' ? 'leagueOne' : 'leagueTwo');
      const comp = gameState.competitions[compKey];
      if (comp && Array.isArray(comp.schedule) && comp.schedule.length > 0) {
        totalRounds = comp.schedule.length;
      } else if (comp && Array.isArray(comp.clubs) && comp.clubs.length >= 2) {
        totalRounds = (comp.clubs.length - 1) * 2;
      }
    }
    const cCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
    const plan = planSeasonSlots(seasonYear, totalRounds, {
      countryCode: activeCC,
      hasLeagueCup: cCfg ? Boolean(cCfg.hasLeagueCup) : (activeCC === 'ENG'),
      hasEft: cCfg ? Boolean(cCfg.hasEft) : (activeCC === 'ENG'),
      hasWinterBreak: cCfg ? Boolean(cCfg.hasWinterBreak) : (activeCC !== 'ENG'),
      winterBreakStart: cCfg ? cCfg.winterBreakStart : null,
      winterBreakEnd: cCfg ? cCfg.winterBreakEnd : null,
      domesticCupCode: cCfg ? cCfg.domesticCupCode : undefined,
      playerDivision: dk,
      playerHasEuro: false
    });
    offsetsMap[dk] = (plan && Array.isArray(plan.matchdayOffsets)) ? plan.matchdayOffsets.slice() : [];
  }

  gameState.divisionMatchdayOffsets = offsetsMap;
  gameState._divisionMatchdayOffsetsMeta = { seasonYear, countryCode: activeCC };
  return offsetsMap;
}

/**
 * 指定日（dayIndex）時点で、プレイヤー所属外の各国内ディビジョンを各自の正規試合日に基づき独立同時進行させる
 */
function advanceIndependentOtherDivisionsForDay(dayIndex) {
  if (typeof gameState === 'undefined' || !gameState || typeof dayIndex !== 'number' || dayIndex < 0) return false;
  const offsetsMap = ensureDivisionMatchdayOffsets(false);
  if (!offsetsMap) return false;

  const playerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';

  // D1の独立バックグラウンド進行（プレイヤーがD2〜D4所属時）
  if (playerDiv !== 'd1' && typeof advanceFirstDivisionBackgroundWeek === 'function' && Array.isArray(offsetsMap.d1) && offsetsMap.d1.length > 0) {
    let expectedD1 = 0;
    for (let i = 0; i < offsetsMap.d1.length; i++) {
      if (offsetsMap.d1[i] <= dayIndex) expectedD1++;
      else break;
    }
    const d1Max = Array.isArray(gameState.clubs) && gameState.clubs.length >= 2
      ? (gameState.clubs.length - 1) * 2
      : offsetsMap.d1.length;
    const targetD1 = Math.min(d1Max, expectedD1);
    let guard = 0;
    while ((gameState.clubs && gameState.clubs[0] ? (gameState.clubs[0].played || 0) : d1Max) < targetD1 && guard < 50) {
      guard++;
      advanceFirstDivisionBackgroundWeek();
    }
  }

  // D2〜D4の独立バックグラウンド進行
  const lowerDefs = [
    { div: 'd2', key: 'championship' },
    { div: 'd3', key: 'leagueOne' },
    { div: 'd4', key: 'leagueTwo' }
  ];
  for (const ld of lowerDefs) {
    if (ld.div === playerDiv) continue;
    const comp = gameState.competitions && gameState.competitions[ld.key];
    if (!comp || !Array.isArray(comp.schedule) || comp.schedule.length === 0) continue;
    const divOffsets = offsetsMap[ld.div];
    if (!Array.isArray(divOffsets) || divOffsets.length === 0) continue;
    const curW = comp.currentWeek || 0;
    if (curW >= comp.schedule.length || (curW < divOffsets.length && divOffsets[curW] > dayIndex)) continue;

    let expectedW = curW;
    while (expectedW < divOffsets.length && divOffsets[expectedW] <= dayIndex) {
      expectedW++;
    }
    const maxW = comp.schedule.length;
    const targetW = Math.min(maxW, expectedW);
    let guard = 0;
    while ((comp.currentWeek || 0) < targetW && guard < 55) {
      guard++;
      advanceLowerDivisionWeek(ld.key, ld.div);
    }
  }
  advanceForeignLeaguesForDay(dayIndex);
  return true;
}

// ==========================================
// 2.5 他国リーグ（5大リーグのうち自国以外の4カ国・1部＆2部）軽量同時進行エンジン
// ==========================================

const FOREIGN_BIG5_COUNTRY_CODES = ['ENG', 'ESP', 'ITA', 'GER', 'FRA'];

function _createLightweightForeignClub(def, countryCode, divKey) {
  return {
    id: def.id,
    name: def.name,
    shortName: def.shortName || '',
    country: def.country || countryCode,
    city: def.city || '',
    primaryColor: def.primaryColor || null,
    secondaryColor: def.secondaryColor || null,
    pattern: def.pattern || null,
    shape: def.shape || null,
    basePower: typeof def.basePower === 'number' ? def.basePower : (divKey === 'd1' ? 70 : 63),
    division: divKey,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    pts: 0,
    prevRank: null,
    recentForm: []
  };
}

function _buildLightweightSchedule(clubs) {
  if (!Array.isArray(clubs) || clubs.length < 2) return [];
  const list = [...clubs];
  if (list.length % 2 === 1) list.push(null);
  const n = list.length;
  const half = n / 2;
  const firstHalf = [];
  const arr = list.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const round = [];
    const fixed = list[0];
    const opp = arr[0];
    if (fixed && opp) {
      const homeFirst = (r % 2 === 0);
      round.push({ homeId: homeFirst ? fixed.id : opp.id, awayId: homeFirst ? opp.id : fixed.id, played: false, homeScore: null, awayScore: null });
    }
    for (let i = 1; i < half; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) {
        const swap = ((r + i) % 2 === 1);
        round.push({ homeId: swap ? b.id : a.id, awayId: swap ? a.id : b.id, played: false, homeScore: null, awayScore: null });
      }
    }
    firstHalf.push(round);
    arr.unshift(arr.pop());
  }
  const secondHalf = firstHalf.map(rnd => rnd.map(m => ({ homeId: m.awayId, awayId: m.homeId, played: false, homeScore: null, awayScore: null })));
  return firstHalf.concat(secondHalf);
}

function _computeForeignDivOffsets(seasonYear, countryCode, divKey, totalRounds) {
  if (typeof planSeasonSlots === 'function') {
    const cCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(countryCode) : null;
    const plan = planSeasonSlots(seasonYear, totalRounds, {
      countryCode,
      hasLeagueCup: cCfg ? Boolean(cCfg.hasLeagueCup) : (countryCode === 'ENG'),
      hasEft: cCfg ? Boolean(cCfg.hasEft) : (countryCode === 'ENG'),
      hasWinterBreak: cCfg ? Boolean(cCfg.hasWinterBreak) : (countryCode !== 'ENG'),
      winterBreakStart: cCfg ? cCfg.winterBreakStart : null,
      winterBreakEnd: cCfg ? cCfg.winterBreakEnd : null,
      domesticCupCode: cCfg ? cCfg.domesticCupCode : undefined,
      playerDivision: divKey,
      playerHasEuro: false
    });
    if (plan && Array.isArray(plan.matchdayOffsets) && plan.matchdayOffsets.length > 0) {
      return plan.matchdayOffsets.slice();
    }
  }
  const out = [];
  const start = 45;
  const span = 270;
  for (let i = 0; i < totalRounds; i++) {
    out.push(start + Math.round((i * span) / Math.max(1, totalRounds - 1)));
  }
  return out;
}

function _sortForeignClubs(clubs) {
  return [...(clubs || [])].sort((a, b) => {
    const ptsDiff = (b.pts || 0) - (a.pts || 0);
    if (ptsDiff !== 0) return ptsDiff;
    const gdDiff = (b.gd || 0) - (a.gd || 0);
    if (gdDiff !== 0) return gdDiff;
    const gfDiff = (b.gf || 0) - (a.gf || 0);
    if (gfDiff !== 0) return gfDiff;
    return (b.basePower || 65) - (a.basePower || 65);
  });
}

function _simLightweightForeignMatch(h, a) {
  const hPow = (h && typeof h.basePower === 'number') ? h.basePower : 68;
  const aPow = (a && typeof a.basePower === 'number') ? a.basePower : 68;
  const diff = (hPow + 2.5) - aPow;
  const hLambda = Math.max(0.35, Math.min(3.4, 1.38 + diff * 0.048));
  const aLambda = Math.max(0.30, Math.min(3.1, 1.12 - diff * 0.042));
  const samplePoisson = (lam) => {
    const L = Math.exp(-lam);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.random();
    } while (p > L && k < 8);
    return k - 1;
  };
  return { homeScore: samplePoisson(hLambda), awayScore: samplePoisson(aLambda) };
}


const FOREIGN_GOAL_POS_WEIGHTS = {
  CF: 16.5, ST: 16.5,
  LW: 17.5, RW: 17.5, WG: 17.5,
  AM: 14.5,
  LM: 10.5, RM: 10.5, SM: 10.5,
  CM: 8.5,
  DM: 4.0,
  CB: 3.5,
  LB: 3.0, RB: 3.0, LWB: 3.2, RWB: 3.2, SB: 3.0,
  GK: 0
};

const FOREIGN_ASSIST_POS_WEIGHTS = {
  AM: 18,
  LW: 15, RW: 15, WG: 15,
  LM: 13, RM: 13, SM: 13,
  CM: 11,
  LB: 7.5, RB: 7.5, LWB: 7.5, RWB: 7.5, SB: 7.5,
  CF: 7.0, ST: 7.0,
  DM: 5.0,
  CB: 1.5,
  GK: 0
};

const FOREIGN_DEF_GK_POS_SET = new Set(['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'SB']);

function getForeignLeagueDivKeys(countryCode = 'ENG') {
  const cc = String(countryCode || 'ENG').toUpperCase();
  const cfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(cc) : null;
  if (cfg && Array.isArray(cfg.divisions) && cfg.divisions.length > 0) {
    return cfg.divisions.slice();
  }
  return cc === 'ENG' ? ['d1', 'd2', 'd3', 'd4'] : ['d1', 'd2'];
}

function getCountryDivDefinitions(countryCode = 'ENG', divKey = 'd1') {
  const cc = String(countryCode || 'ENG').toUpperCase();
  if (divKey === 'd1') return getCountryD1Definitions(cc) || [];
  if (divKey === 'd2') return getCountryD2Definitions(cc) || [];
  if (cc === 'ENG' && divKey === 'd3') {
    return (typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(LEAGUE_ONE_CLUBS_DEFINITIONS))
      ? LEAGUE_ONE_CLUBS_DEFINITIONS
      : [];
  }
  if (cc === 'ENG' && divKey === 'd4') {
    return (typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(LEAGUE_TWO_CLUBS_DEFINITIONS))
      ? LEAGUE_TWO_CLUBS_DEFINITIONS
      : [];
  }
  return [];
}

function _buildForeignDivObject(seasonYear, cc, divKey, defs) {
  const clubs = (defs || []).map(d => _createLightweightForeignClub(d, cc, divKey));
  const rounds = Math.max(2, (clubs.length - 1) * 2);
  return {
    currentWeek: 0,
    matchdayOffsets: _computeForeignDivOffsets(seasonYear, cc, divKey, rounds),
    clubs,
    schedule: _buildLightweightSchedule(clubs)
  };
}

/**
 * gameState.foreignLeagues で管理されている他国（ENGは1〜4部、他国は1〜2部）のクラブID集合を返す。
 * advanceEuropeanTransferListMatchweek() が該当クラブの選手を二重更新・ランダム加算しないために使用する。
 */
function getForeignManagedClubIdSet() {
  const ids = new Set();
  if (typeof gameState === 'undefined' || !gameState || !gameState.foreignLeagues || typeof gameState.foreignLeagues !== 'object') {
    return ids;
  }
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  for (const [cc, entry] of Object.entries(gameState.foreignLeagues)) {
    if (!entry || cc === activeCC) continue;
    for (const dk of getForeignLeagueDivKeys(cc)) {
      const clubs = entry[dk] && Array.isArray(entry[dk].clubs) ? entry[dk].clubs : null;
      if (!clubs) continue;
      for (const c of clubs) {
        if (c && c.id) ids.add(c.id);
      }
    }
  }
  return ids;
}

let _foreignClubPlayersIndexCache = null;
let _foreignClubPlayersIndexCacheKey = '';

/**
 * 既存の他国選手（euroTransferList および欧州コンペ参加クラブ所属選手）を clubId ごとに索引化する（週次キャッシュ付き）
 */
function _buildForeignClubPlayersIndex(forceRebuild = false) {
  if (typeof gameState === 'undefined' || !gameState) return new Map();
  const euroLen = Array.isArray(gameState.euroTransferList) ? gameState.euroTransferList.length : 0;
  const cacheKey = `${gameState.season || 1}_${gameState.currentWeek || 0}_${euroLen}`;
  if (!forceRebuild && _foreignClubPlayersIndexCache && _foreignClubPlayersIndexCacheKey === cacheKey) {
    return _foreignClubPlayersIndexCache;
  }
  const byClub = new Map();
  const seenPlayerIds = new Set();
  const pushPlayer = (p, fallbackClubId = null) => {
    if (!p || p.isRetired || !p.id || seenPlayerIds.has(p.id)) return;
    const cid = p.euroClubId || p.clubId || fallbackClubId;
    if (!cid) return;
    seenPlayerIds.add(p.id);
    if (!byClub.has(cid)) byClub.set(cid, []);
    byClub.get(cid).push(p);
  };
  if (Array.isArray(gameState.euroTransferList)) {
    for (const p of gameState.euroTransferList) {
      pushPlayer(p);
    }
  }
  if (typeof getEuropeanCompetitionClubsWithPlayers === 'function') {
    for (const c of getEuropeanCompetitionClubsWithPlayers()) {
      if (!c || !Array.isArray(c.players)) continue;
      for (const p of c.players) {
        pushPlayer(p, c.id);
      }
    }
  }
  _foreignClubPlayersIndexCache = byClub;
  _foreignClubPlayersIndexCacheKey = cacheKey;
  return byClub;
}

function _pickWeightedFromEntries(entries, virtualOtherWeight = 0) {
  let total = virtualOtherWeight;
  for (let i = 0; i < entries.length; i++) total += entries[i].weight;
  if (total <= 0) return null;
  let r = Math.random() * total;
  if (virtualOtherWeight > 0) {
    if (r < virtualOtherWeight) return null;
    r -= virtualOtherWeight;
  }
  for (let i = 0; i < entries.length; i++) {
    r -= entries[i].weight;
    if (r <= 0) return entries[i].player;
  }
  return entries.length > 0 ? entries[entries.length - 1].player : null;
}

/**
 * 他国リーグ／カップの1試合結果（スコア・勝敗）を、そのクラブに紐づく既存選手（euroTransferList 等）の成績へ同期反映する
 */
function _syncForeignClubMatchPlayerStats(club, scored, conceded, isWin, isDraw, playerIndex, compKey = null) {
  if (!club || !club.id || !playerIndex) return;
  const clubPlayers = playerIndex.get(club.id);
  if (!clubPlayers || clubPlayers.length === 0) return;

  const clampFn = (v, lo, hi) => (typeof clamp === 'function' ? clamp(v, lo, hi) : Math.max(lo, Math.min(hi, v)));
  const getPos = (p) => p.primaryPosition || p.pos || 'CM';
  const getOvr = (p) => {
    if (typeof getPlayerOverallRating === 'function') return getPlayerOverallRating(p);
    return (typeof p.ovr === 'number') ? p.ovr : 69;
  };

  const nonRetired = clubPlayers.filter(p => p && !p.isRetired);
  if (nonRetired.length === 0) return;
  const healthy = nonRetired.filter(p => !((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0));
  const avail = healthy.length > 0 ? healthy : nonRetired;

  const starters = [];
  const subs = [];
  if (avail.length >= 11) {
    const gks = avail.filter(p => getPos(p) === 'GK');
    const outfields = avail.filter(p => getPos(p) !== 'GK');
    const starterGkPool = gks.filter(p => p.isStarter);
    let chosenGk = null;
    if (gks.length === 1) {
      chosenGk = gks[0];
    } else if (gks.length > 1) {
      const backupGks = gks.filter(p => !p.isStarter);
      if (starterGkPool.length > 0 && (backupGks.length === 0 || Math.random() >= 0.08)) {
        chosenGk = starterGkPool[0];
      } else {
        const sortedGks = [...gks].sort((a, b) => getOvr(b) - getOvr(a));
        chosenGk = (backupGks.length > 0 && Math.random() < 0.08)
          ? backupGks[Math.floor(Math.random() * backupGks.length)]
          : sortedGks[0];
      }
    }
    if (chosenGk) starters.push(chosenGk);

    const rankedOutfield = outfields
      .map(p => ({ p, score: (p.isStarter ? 6 : 0) + getOvr(p) * 0.1 + Math.random() * 4.5 }))
      .sort((a, b) => b.score - a.score);
    const needOutfield = Math.max(0, 11 - starters.length);
    for (let i = 0; i < Math.min(needOutfield, rankedOutfield.length); i++) {
      starters.push(rankedOutfield[i].p);
    }
    const remainingOutfield = rankedOutfield.slice(needOutfield).map(x => x.p);
    if (starters.length < 11) {
      const usedSet = new Set(starters.map(p => p.id));
      for (const p of avail) {
        if (starters.length >= 11) break;
        if (!usedSet.has(p.id)) {
          starters.push(p);
          usedSet.add(p.id);
        }
      }
    }
    const desiredSubs = Math.min(remainingOutfield.length, 3 + (Math.random() < 0.45 ? 1 : 0));
    const subPool = remainingOutfield
      .map(p => ({ p, score: getOvr(p) * 0.1 + Math.random() * 4.0 }))
      .sort((a, b) => b.score - a.score);
    for (let i = 0; i < desiredSubs; i++) {
      subs.push(subPool[i].p);
    }
  } else {
    // 移籍等で一部選手しか残っていないクラブは個別の出場確率で判定し、後段で未登録選手分の重みを設けて過剰集中を防ぐ
    for (const p of avail) {
      const ovr = getOvr(p);
      const availFactor = typeof getInjuryAvailabilityFactor === 'function' ? getInjuryAvailabilityFactor(p) : 1.0;
      const baseProb = p.isStarter ? 0.85 : (ovr >= 78 ? 0.78 : (ovr >= 72 ? 0.62 : 0.45));
      if (Math.random() < clampFn(baseProb * availFactor, 0.22, 0.94)) {
        if (p.isStarter) starters.push(p);
        else subs.push(p);
      }
    }
  }

  const playedEntries = [];
  starters.forEach(p => playedEntries.push({ p, isStarterMatch: true }));
  subs.forEach(p => playedEntries.push({ p, isStarterMatch: false }));
  if (playedEntries.length === 0) return;

  // 得点・アシストの割り振り（チームスコアに同期。少人数クラブは未表示選手分のダミー重みで過剰集中を防止）
  const goalsMap = new Map();
  const assistsMap = new Map();
  const safeScored = Math.max(0, Math.round(scored || 0));
  const safeConceded = Math.max(0, Math.round(conceded || 0));
  if (safeScored > 0) {
    const isFullSquad = avail.length >= 11;
    const starterOutfieldCount = starters.filter(p => getPos(p) !== 'GK').length;
    const missingOutfield = isFullSquad ? 0 : Math.max(0, 10 - starterOutfieldCount);
    const virtualGoalOther = missingOutfield * 8.5;
    const virtualAssistOther = missingOutfield * 9.5;

    const goalCandidates = playedEntries
      .map(({ p, isStarterMatch }) => {
        const pos = getPos(p);
        const baseW = FOREIGN_GOAL_POS_WEIGHTS[pos] !== undefined ? FOREIGN_GOAL_POS_WEIGHTS[pos] : 6.0;
        if (baseW <= 0) return null;
        const atk = typeof getPlayerAttackEval === 'function' ? getPlayerAttackEval(p) : getOvr(p);
        const weight = baseW * Math.max(0.55, 1 + (atk - 70) * 0.025) * (isStarterMatch ? 1.0 : 0.55);
        return { player: p, weight };
      })
      .filter(Boolean);

    for (let g = 0; g < safeScored; g++) {
      const scorer = _pickWeightedFromEntries(goalCandidates, virtualGoalOther);
      if (!scorer) continue;
      goalsMap.set(scorer.id, (goalsMap.get(scorer.id) || 0) + 1);

      if (Math.random() < 0.75) {
        const assistCandidates = playedEntries
          .map(({ p, isStarterMatch }) => {
            if (p.id === scorer.id) return null;
            const pos = getPos(p);
            const baseW = FOREIGN_ASSIST_POS_WEIGHTS[pos] !== undefined ? FOREIGN_ASSIST_POS_WEIGHTS[pos] : 8.0;
            if (baseW <= 0) return null;
            const passEval = typeof getPlayerFiveAttributes === 'function' ? (getPlayerFiveAttributes(p).passing || getOvr(p)) : getOvr(p);
            const weight = baseW * Math.max(0.55, 1 + (passEval - 70) * 0.02) * (isStarterMatch ? 1.0 : 0.55);
            return { player: p, weight };
          })
          .filter(Boolean);
        const assister = _pickWeightedFromEntries(assistCandidates, virtualAssistOther);
        if (assister) {
          assistsMap.set(assister.id, (assistsMap.get(assister.id) || 0) + 1);
        }
      }
    }
  }

  const sideAgg = {
    playerCount: 0, shots: 0, onTarget: 0, xg: 0,
    passes: 0, passesCompleted: 0, crosses: 0, saves: 0,
    tackles: 0, interceptions: 0, clearances: 0, blocks: 0,
    fouls: 0, yellowCards: 0, redCards: 0,
    bestRating: -1, bestPlayer: null,
    gkRef: null,
    blockRefs: []
  };
  for (const { p, isStarterMatch } of playedEntries) {
    const pos = getPos(p);
    const isDefOrGk = FOREIGN_DEF_GK_POS_SET.has(pos);
    const gIn = goalsMap.get(p.id) || 0;
    const aIn = assistsMap.get(p.id) || 0;
    const ovr = getOvr(p);

    let rat = isStarterMatch ? 6.6 : 6.4;
    rat += clampFn((ovr - 70) * 0.025, -0.20, 0.45);
    if (isWin) rat += 0.35;
    else if (!isDraw) rat -= 0.30;
    if (isStarterMatch && isDefOrGk) {
      if (safeConceded === 0) rat += 0.45;
      else if (safeConceded >= 4) rat -= 0.5;
      else if (safeConceded === 3) rat -= 0.3;
    }
    rat += gIn * 0.8 + aIn * 0.5 + (Math.random() * 0.6 - 0.3);
    rat = Number(clampFn(rat, 5.2, 9.6).toFixed(1));

    p.appearances = (p.appearances || 0) + 1;
    if (typeof recordPlayerSeasonClubAppearance === 'function') recordPlayerSeasonClubAppearance(p, club.id);
    if (typeof recordPlayerClubStintDelta === 'function') {
      recordPlayerClubStintDelta(p, club, club.name, {
        appearances: 1,
        goals: gIn,
        assists: aIn,
        totalRating: rat,
        ratedAppearances: 1,
        cleanSheets: (isStarterMatch && isDefOrGk && safeConceded === 0) ? 1 : 0
      });
    }
    p.ratedAppearances = (p.ratedAppearances || 0) + 1;
    p.goals = (p.goals || 0) + gIn;
    p.assists = (p.assists || 0) + aIn;
    p.totalRating = Number(((p.totalRating || 0) + rat).toFixed(2));
    p.lastMatchRating = rat;
    if (!p.careerStats) p.careerStats = { appearances: 0, goals: 0, assists: 0, cleanSheets: 0 };
    p.careerStats.appearances = (p.careerStats.appearances || 0) + 1;
    p.careerStats.goals = (p.careerStats.goals || 0) + gIn;
    p.careerStats.assists = (p.careerStats.assists || 0) + aIn;
    if (isStarterMatch && isDefOrGk && safeConceded === 0) {
      p.cleanSheets = (p.cleanSheets || 0) + 1;
      p.careerStats.cleanSheets = (p.careerStats.cleanSheets || 0) + 1;
    }
    const extData = typeof ensurePlayerExtStats === 'function' ? ensurePlayerExtStats(p) : null;
    const mins = isStarterMatch ? (Math.random() < 0.25 ? 72 : 90) : 22;
    const mr = mins / 90;
    const isGk = pos === 'GK';
    const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB', 'SB'].includes(pos);
    const isFw = ['CF', 'ST', 'LW', 'RW', 'WG'].includes(pos);
    const sh = isGk ? 0 : Math.max(gIn, Math.round((isFw ? 2.4 : (isDef ? 0.4 : 1.1)) * mr + Math.random()));
    const sot = isGk ? 0 : Math.max(gIn, Math.min(sh, Math.round(sh * 0.44)));
    const pXg = Number((gIn * 0.34 + Math.max(0, sh - gIn) * 0.09).toFixed(2));
    const pa = Math.max(8, Math.round((isGk ? 26 : (isDef ? 48 : (isFw ? 24 : 46))) * mr));
    const pc = Math.round(pa * clampFn(0.75 + (ovr - 70) * 0.005, 0.65, 0.92));
    const pDr = isGk ? 0 : Math.round((isFw ? 1.8 : (isDef ? 0.4 : 1.1)) * mr);
    const pKp = isGk ? 0 : Math.max(aIn, Math.round((isDef ? 0.5 : 1.3) * mr));
    const pXa = Number((aIn * 0.28 + (isGk ? 0 : 0.08 * mr)).toFixed(2));
    const pCr = ['LW', 'RW', 'WG', 'LB', 'RB', 'LWB', 'RWB', 'LM', 'RM'].includes(pos) ? Math.round(1.2 * mr) : 0;
    const pLb = (isGk || pos === 'CB' || pos === 'DM') ? Math.round(2.4 * mr) : Math.round(0.6 * mr);
    const pTk = isGk ? 0 : Math.round((isDef || pos === 'DM' ? 2.2 : 1.0) * mr);
    const pIc = isGk ? 0 : Math.round((isDef || pos === 'DM' ? 1.5 : 0.6) * mr);
    const pCl = pos === 'CB' ? Math.round(3.4 * mr) : (isDef || isGk ? Math.round(1.4 * mr) : 0);
    const pBl = pos === 'CB' ? Math.round(0.8 * mr) : 0;
    const pAw = (pos === 'CB' || pos === 'CF' || pos === 'ST') ? Math.round(2.1 * mr) : Math.round(0.6 * mr);
    const pFl = isGk ? 0 : Math.round(0.9 * mr);
    const gkSaves = isGk ? Math.max(1, Math.round(2.6 + Math.random() * 2.5)) : 0;
    const pYc = (!isGk && Math.random() < (isDef || pos === 'DM' ? 0.14 : 0.08)) ? 1 : 0;
    const pRc = (!isGk && Math.random() < 0.004) ? 1 : 0;
    if (pYc > 0) {
      p.yellowCards = (p.yellowCards || 0) + pYc;
      p.careerStats.yellowCards = (p.careerStats.yellowCards || 0) + pYc;
    }
    if (pRc > 0) {
      p.redCards = (p.redCards || 0) + pRc;
      p.careerStats.redCards = (p.careerStats.redCards || 0) + pRc;
    }
    if (extData) {
      extData.starts += isStarterMatch ? 1 : 0;
      extData.subApps += isStarterMatch ? 0 : 1;
      extData.minutes += mins;
      extData.shots += sh;
      extData.shotsOnTarget += sot;
      extData.xg = Number((extData.xg + pXg).toFixed(2));
      extData.dribbles += pDr;
      extData.keyPasses += pKp;
      extData.xa = Number((extData.xa + pXa).toFixed(2));
      extData.passesAttempted += pa;
      extData.passesCompleted += pc;
      extData.crosses += pCr;
      extData.longBallsCompleted += pLb;
      extData.tackles += pTk;
      extData.interceptions += pIc;
      extData.clearances += pCl;
      extData.blocks += pBl;
      extData.aerialsWon += pAw;
      extData.fouls += pFl;
      if (isGk) {
        extData.saves += gkSaves;
        extData.goalsConceded += safeConceded;
        extData.psxgFaced = Number((extData.psxgFaced + safeConceded * 0.8 + 0.45).toFixed(2));
      }
    }
    if (typeof sideAgg !== 'undefined' && sideAgg) {
      sideAgg.playerCount += 1;
      sideAgg.shots += sh;
      sideAgg.onTarget += sot;
      sideAgg.xg = Number((sideAgg.xg + pXg).toFixed(2));
      sideAgg.passes += pa;
      sideAgg.passesCompleted += pc;
      sideAgg.crosses += pCr;
      sideAgg.saves += gkSaves;
      sideAgg.tackles += pTk;
      sideAgg.interceptions += pIc;
      sideAgg.clearances += pCl;
      sideAgg.blocks += pBl;
      sideAgg.fouls += pFl;
      sideAgg.yellowCards += pYc;
      sideAgg.redCards += pRc;
      if (rat > sideAgg.bestRating) {
        sideAgg.bestRating = rat;
        sideAgg.bestPlayer = p;
      }
    }
    let bktEntryRef = null;
    if (compKey && typeof ensureCompetitionStatsBucket === 'function') {
      const bkt = ensureCompetitionStatsBucket(compKey);
      if (bkt) {
        if (!bkt[p.id]) {
          bkt[p.id] = {
            id: p.id, name: p.name, fullName: p.fullName || p.name, nationality: p.nationality || null,
            pos, squadNumber: p.squadNumber || null, clubId: club.id, clubName: club.name, isPlayerClub: false,
            apps: 0, ratedApps: 0, goals: 0, assists: 0, totalRating: 0, cleanSheets: 0, momCount: 0, yellowCards: 0, redCards: 0,
            ...(typeof createEmptyPlayerExtStats === 'function' ? createEmptyPlayerExtStats() : {})
          };
        }
        const e = bkt[p.id];
        const sn = (v) => (typeof v === 'number' && Number.isFinite(v)) ? v : 0;
        bktEntryRef = e;
        e.apps = sn(e.apps) + 1;
        e.ratedApps = sn(e.ratedApps) + 1;
        e.goals = sn(e.goals) + gIn;
        e.assists = sn(e.assists) + aIn;
        e.totalRating = Number((sn(e.totalRating) + rat).toFixed(2));
        if (isStarterMatch && isDefOrGk && safeConceded === 0) e.cleanSheets = sn(e.cleanSheets) + 1;
        e.yellowCards = sn(e.yellowCards) + pYc;
        e.redCards = sn(e.redCards) + pRc;
        e.starts = sn(e.starts) + (isStarterMatch ? 1 : 0);
        e.subApps = sn(e.subApps) + (isStarterMatch ? 0 : 1);
        e.minutes = sn(e.minutes) + mins;
        e.shots = sn(e.shots) + sh;
        e.shotsOnTarget = sn(e.shotsOnTarget) + sot;
        e.xg = Number((sn(e.xg) + pXg).toFixed(2));
        e.dribbles = sn(e.dribbles) + pDr;
        e.keyPasses = sn(e.keyPasses) + pKp;
        e.xa = Number((sn(e.xa) + pXa).toFixed(2));
        e.passesAttempted = sn(e.passesAttempted) + pa;
        e.passesCompleted = sn(e.passesCompleted) + pc;
        e.crosses = sn(e.crosses) + pCr;
        e.longBallsCompleted = sn(e.longBallsCompleted) + pLb;
        e.tackles = sn(e.tackles) + pTk;
        e.interceptions = sn(e.interceptions) + pIc;
        e.clearances = sn(e.clearances) + pCl;
        e.blocks = sn(e.blocks) + pBl;
        e.aerialsWon = sn(e.aerialsWon) + pAw;
        e.fouls = sn(e.fouls) + pFl;
        if (isGk) {
          e.saves = sn(e.saves) + gkSaves;
          e.goalsConceded = sn(e.goalsConceded) + safeConceded;
          e.psxgFaced = Number((sn(e.psxgFaced) + safeConceded * 0.8 + 0.45).toFixed(2));
        }
      }
    }
    if (isGk && !sideAgg.gkRef) {
      sideAgg.gkRef = { extData, bktEntry: bktEntryRef };
    }
    if (pBl > 0) {
      sideAgg.blockRefs.push({ extData, bktEntry: bktEntryRef, added: pBl });
    }
  }
  return sideAgg;
}

function _awardForeignMatchMom(hAgg, aAgg, compKey = null) {
  const momPick = (hAgg && hAgg.bestPlayer && (!aAgg || !aAgg.bestPlayer || hAgg.bestRating >= aAgg.bestRating))
    ? hAgg.bestPlayer
    : (aAgg && aAgg.bestPlayer ? aAgg.bestPlayer : null);
  if (!momPick) return null;
  momPick.momCount = (momPick.momCount || 0) + 1;
  if (!momPick.careerStats) momPick.careerStats = { appearances: momPick.appearances || 0, goals: momPick.goals || 0, assists: momPick.assists || 0 };
  momPick.careerStats.momCount = (momPick.careerStats.momCount || 0) + 1;
  if (compKey && typeof ensureCompetitionStatsBucket === 'function') {
    const bktMom = ensureCompetitionStatsBucket(compKey);
    if (bktMom && bktMom[momPick.id]) bktMom[momPick.id].momCount = ((typeof bktMom[momPick.id].momCount === 'number' && Number.isFinite(bktMom[momPick.id].momCount)) ? bktMom[momPick.id].momCount : 0) + 1;
  }
  return momPick;
}

function _reconcileForeignSideSavesAndBlocks(agg, expectedSaves, expectedBlocks) {
  if (!agg) return;
  if (agg.gkRef && typeof expectedSaves === 'number' && !Number.isNaN(expectedSaves)) {
    const deltaSv = expectedSaves - (agg.saves || 0);
    if (deltaSv !== 0) {
      if (agg.gkRef.extData) agg.gkRef.extData.saves = Math.max(0, (agg.gkRef.extData.saves || 0) + deltaSv);
      if (agg.gkRef.bktEntry) agg.gkRef.bktEntry.saves = Math.max(0, (agg.gkRef.bktEntry.saves || 0) + deltaSv);
      agg.saves = Math.max(0, expectedSaves);
    }
  }
  if (Array.isArray(agg.blockRefs) && typeof expectedBlocks === 'number' && !Number.isNaN(expectedBlocks)) {
    let excess = (agg.blocks || 0) - expectedBlocks;
    let idx = agg.blockRefs.length - 1;
    while (excess > 0 && idx >= 0) {
      const ref = agg.blockRefs[idx];
      const take = Math.min(excess, ref.added || 0);
      if (take > 0) {
        if (ref.extData) ref.extData.blocks = Math.max(0, (ref.extData.blocks || 0) - take);
        if (ref.bktEntry) ref.bktEntry.blocks = Math.max(0, (ref.bktEntry.blocks || 0) - take);
        ref.added -= take;
        agg.blocks -= take;
        excess -= take;
      }
      idx -= 1;
    }
  }
}

function _advanceForeignDivOneWeek(divObj, playerIndex = null, compKey = null) {
  if (!divObj || !Array.isArray(divObj.clubs) || !Array.isArray(divObj.schedule)) return;
  const weekIdx = divObj.currentWeek || 0;
  if (weekIdx >= divObj.schedule.length) return;
  const matches = divObj.schedule[weekIdx];
  if (!Array.isArray(matches)) return;

  const sortedBefore = _sortForeignClubs(divObj.clubs);
  sortedBefore.forEach((c, idx) => { c.prevRank = idx + 1; });

  const clubMap = new Map();
  divObj.clubs.forEach(c => { if (c && c.id) clubMap.set(c.id, c); });
  const pIndex = playerIndex || _buildForeignClubPlayersIndex();

  for (const m of matches) {
    if (!m || m.played) continue;
    const h = clubMap.get(m.homeId);
    const a = clubMap.get(m.awayId);
    if (!h || !a) continue;
    const res = _simLightweightForeignMatch(h, a);
    m.homeScore = res.homeScore;
    m.awayScore = res.awayScore;
    m.played = true;

    h.played = (h.played || 0) + 1;
    a.played = (a.played || 0) + 1;
    h.gf = (h.gf || 0) + res.homeScore;
    h.ga = (h.ga || 0) + res.awayScore;
    h.gd = h.gf - h.ga;
    a.gf = (a.gf || 0) + res.awayScore;
    a.ga = (a.ga || 0) + res.homeScore;
    a.gd = a.gf - a.ga;

    if (!Array.isArray(h.recentForm)) h.recentForm = [];
    if (!Array.isArray(a.recentForm)) a.recentForm = [];
    const isHomeWin = res.homeScore > res.awayScore;
    const isAwayWin = res.homeScore < res.awayScore;
    const isDraw = res.homeScore === res.awayScore;
    if (isHomeWin) {
      h.won = (h.won || 0) + 1; h.pts = (h.pts || 0) + 3;
      a.lost = (a.lost || 0) + 1;
      h.recentForm.push('W'); a.recentForm.push('L');
    } else if (isAwayWin) {
      a.won = (a.won || 0) + 1; a.pts = (a.pts || 0) + 3;
      h.lost = (h.lost || 0) + 1;
      h.recentForm.push('L'); a.recentForm.push('W');
    } else {
      h.drawn = (h.drawn || 0) + 1; h.pts = (h.pts || 0) + 1;
      a.drawn = (a.drawn || 0) + 1; a.pts = (a.pts || 0) + 1;
      h.recentForm.push('D'); a.recentForm.push('D');
    }
    if (h.recentForm.length > 5) h.recentForm.shift();
    if (a.recentForm.length > 5) a.recentForm.shift();

    // 方式A: 該当クラブの既存選手（移籍リスト・欧州戦クラブ）のみチーム得失点と同期更新
    const hAgg = _syncForeignClubMatchPlayerStats(h, res.homeScore, res.awayScore, isHomeWin, isDraw, pIndex, compKey);
    const aAgg = _syncForeignClubMatchPlayerStats(a, res.awayScore, res.homeScore, isAwayWin, isDraw, pIndex, compKey);
    _awardForeignMatchMom(hAgg, aAgg, compKey);

    if (typeof recordMatchTeamStatsForClubs === 'function') {
      const mkSimpleScorers = (cnt, seedBase) => {
        const list = [];
        const types = ['openPlay', 'openPlay', 'counter', 'crossHeader', 'corner', 'longShot', 'penalty'];
        for (let gi = 0; gi < cnt; gi++) {
          list.push({ minute: 5 + ((seedBase * 19 + gi * 23) % 83), goalType: types[(seedBase + gi * 3) % types.length] });
        }
        return list;
      };
      const fKey = compKey || (divObj && divObj.country && divObj.division ? `foreign:${divObj.country}:${divObj.division}` : 'foreign_div');
      const useHAgg = Boolean(hAgg && hAgg.playerCount >= 11);
      const useAAgg = Boolean(aAgg && aAgg.playerCount >= 11);
      const foreignMatchPayload = {
        week: weekIdx + 1,
        compKey: fKey,
        homeScore: res.homeScore,
        awayScore: res.awayScore,
        ...(useHAgg ? {
          homeShots: Math.max(res.homeScore, hAgg.shots),
          homeOnTarget: Math.max(res.homeScore, Math.min(Math.max(res.homeScore, hAgg.shots), hAgg.onTarget)),
          homeXg: hAgg.xg,
          homePasses: hAgg.passes,
          homePassAccuracy: hAgg.passes > 0 ? Math.round((hAgg.passesCompleted / hAgg.passes) * 100) : undefined,
          homeCrosses: hAgg.crosses,
          homeSaves: hAgg.saves,
          homeTackles: hAgg.tackles,
          homeInterceptions: hAgg.interceptions,
          homeClearances: hAgg.clearances,
          homeBlocks: hAgg.blocks,
          homeFouls: Math.max(hAgg.yellowCards + hAgg.redCards * 2, hAgg.fouls),
          homeYellowCards: hAgg.yellowCards,
          homeRedCards: hAgg.redCards
        } : {}),
        ...(useAAgg ? {
          awayShots: Math.max(res.awayScore, aAgg.shots),
          awayOnTarget: Math.max(res.awayScore, Math.min(Math.max(res.awayScore, aAgg.shots), aAgg.onTarget)),
          awayXg: aAgg.xg,
          awayPasses: aAgg.passes,
          awayPassAccuracy: aAgg.passes > 0 ? Math.round((aAgg.passesCompleted / aAgg.passes) * 100) : undefined,
          awayCrosses: aAgg.crosses,
          awaySaves: aAgg.saves,
          awayTackles: aAgg.tackles,
          awayInterceptions: aAgg.interceptions,
          awayClearances: aAgg.clearances,
          awayBlocks: aAgg.blocks,
          awayFouls: Math.max(aAgg.yellowCards + aAgg.redCards * 2, aAgg.fouls),
          awayYellowCards: aAgg.yellowCards,
          awayRedCards: aAgg.redCards
        } : {}),
        homeScorers: mkSimpleScorers(res.homeScore, weekIdx * 7 + (h.played || 1)),
        awayScorers: mkSimpleScorers(res.awayScore, weekIdx * 11 + (a.played || 1))
      };
      recordMatchTeamStatsForClubs(fKey, h, a, foreignMatchPayload);
      if (useHAgg) _reconcileForeignSideSavesAndBlocks(hAgg, foreignMatchPayload.homeSaves, foreignMatchPayload.homeBlocks);
      if (useAAgg) _reconcileForeignSideSavesAndBlocks(aAgg, foreignMatchPayload.awaySaves, foreignMatchPayload.awayBlocks);
    }
  }
  divObj.currentWeek = weekIdx + 1;
}

if (typeof window !== 'undefined') {
  window._buildForeignClubPlayersIndex = _buildForeignClubPlayersIndex;
}


const FOREIGN_CUP_ROUND_KEYS = ['R32', 'R16', 'QF', 'SF', 'FINAL'];
const FOREIGN_CUP_ROUND_OFFSETS = { R32: 198, R16: 228, QF: 260, SF: 295, FINAL: 322 };
const FOREIGN_LEAGUE_CUP_ROUND_OFFSETS = { R32: 85, R16: 120, QF: 170, SF: 195, FINAL: 245 };

function _slimForeignCupClub(c) {
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    shortName: c.shortName || '',
    country: c.country || '',
    primaryColor: c.primaryColor || null,
    secondaryColor: c.secondaryColor || null,
    pattern: c.pattern || null,
    shape: c.shape || null,
    basePower: typeof c.basePower === 'number' ? c.basePower : 68
  };
}

function _buildForeignCupObject(cc, d1Clubs, d2Clubs, overrideOpts = null) {
  const cfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(cc) : null;
  const cupName = (overrideOpts && overrideOpts.name) || ((cfg && cfg.domesticCupName) ? cfg.domesticCupName : `${cc} カップ`);
  const cupEnName = (overrideOpts && overrideOpts.enName) || ((cfg && cfg.domesticCupEnName) ? cfg.domesticCupEnName : `${cc} CUP`);
  const cupCode = (overrideOpts && overrideOpts.shortCode) || ((cfg && cfg.domesticCupCode) ? cfg.domesticCupCode : `${cc}-CUP`);
  const offsets = (overrideOpts && overrideOpts.roundOffsets) ? overrideOpts.roundOffsets : FOREIGN_CUP_ROUND_OFFSETS;

  const pool = [...(d1Clubs || []).map(_slimForeignCupClub)];
  const d2Sorted = [...(d2Clubs || [])].sort((a, b) => ((b.pts || 0) - (a.pts || 0)) || ((b.basePower || 63) - (a.basePower || 63)));
  for (const c of d2Sorted) {
    if (pool.length >= 32) break;
    if (c && !pool.some(x => x && x.id === c.id)) {
      pool.push(_slimForeignCupClub(c));
    }
  }
  const participants = pool.slice(0, 32);
  // シャッフルして16試合のR32カードを生成
  for (let i = participants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = participants[i];
    participants[i] = participants[j];
    participants[j] = tmp;
  }
  const r32 = [];
  for (let i = 0; i + 1 < participants.length; i += 2) {
    const h = participants[i];
    const a = participants[i + 1];
    r32.push({
      homeId: h.id,
      awayId: a.id,
      homeClub: h,
      awayClub: a,
      played: false,
      homeScore: null,
      awayScore: null,
      pkHome: null,
      pkAway: null,
      winnerId: null
    });
  }
  return {
    name: cupName,
    enName: cupEnName,
    shortCode: cupCode,
    country: cc,
    roundOffsets: { ...offsets },
    rounds: { R32: r32, R16: [], QF: [], SF: [], FINAL: [] },
    winner: null
  };
}

function _buildForeignLeagueCupObject(cc, d1Clubs, d2Clubs) {
  const cfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(cc) : null;
  if (!(cfg ? Boolean(cfg.hasLeagueCup) : cc === 'ENG')) return null;
  return _buildForeignCupObject(cc, d1Clubs, d2Clubs, {
    name: 'リーグ・カップ',
    enName: 'LEAGUE CUP',
    shortCode: 'L-CUP',
    roundOffsets: FOREIGN_LEAGUE_CUP_ROUND_OFFSETS
  });
}

function _advanceForeignCupRound(cupObj, roundKey, playerIndex = null, compKey = null) {
  if (!cupObj || !cupObj.rounds || !Array.isArray(cupObj.rounds[roundKey])) return;
  const matches = cupObj.rounds[roundKey];
  if (matches.length === 0) return;

  const resolvedCompKey = compKey || (cupObj.country
    ? `foreign:${cupObj.country}:${cupObj.shortCode === 'L-CUP' ? 'lcup' : 'cup'}`
    : null);
  let pIndex = playerIndex;
  const winners = [];
  for (const m of matches) {
    if (!m) continue;
    if (!m.played) {
      const res = _simLightweightForeignMatch(m.homeClub, m.awayClub);
      m.homeScore = res.homeScore;
      m.awayScore = res.awayScore;
      m.played = true;
      const isHomeWin = res.homeScore > res.awayScore;
      const isAwayWin = res.awayScore > res.homeScore;
      const isDraw = res.homeScore === res.awayScore;
      if (isHomeWin) {
        m.winnerId = m.homeId;
      } else if (isAwayWin) {
        m.winnerId = m.awayId;
      } else {
        // 引き分け時はPK戦で決着
        let pH = 3 + Math.floor(Math.random() * 3);
        let pA = 3 + Math.floor(Math.random() * 3);
        if (pH === pA) {
          if (Math.random() < 0.52) pH += 1;
          else pA += 1;
        }
        m.pkHome = pH;
        m.pkAway = pA;
        m.winnerId = pH > pA ? m.homeId : m.awayId;
      }
      if (!pIndex) pIndex = _buildForeignClubPlayersIndex();
      const hCupAgg = _syncForeignClubMatchPlayerStats(m.homeClub, res.homeScore, res.awayScore, isHomeWin, isDraw, pIndex, resolvedCompKey);
      const aCupAgg = _syncForeignClubMatchPlayerStats(m.awayClub, res.awayScore, res.homeScore, isAwayWin, isDraw, pIndex, resolvedCompKey);
      _awardForeignMatchMom(hCupAgg, aCupAgg, resolvedCompKey);
    }
    const wClub = m.winnerId === m.homeId ? m.homeClub : m.awayClub;
    if (wClub) winners.push(wClub);
  }

  const rIdx = FOREIGN_CUP_ROUND_KEYS.indexOf(roundKey);
  if (rIdx >= 0 && rIdx + 1 < FOREIGN_CUP_ROUND_KEYS.length) {
    const nextKey = FOREIGN_CUP_ROUND_KEYS[rIdx + 1];
    if (!Array.isArray(cupObj.rounds[nextKey]) || cupObj.rounds[nextKey].length === 0) {
      const nextMatches = [];
      for (let i = 0; i + 1 < winners.length; i += 2) {
        const h = winners[i];
        const a = winners[i + 1];
        nextMatches.push({
          homeId: h.id,
          awayId: a.id,
          homeClub: h,
          awayClub: a,
          played: false,
          homeScore: null,
          awayScore: null,
          pkHome: null,
          pkAway: null,
          winnerId: null
        });
      }
      cupObj.rounds[nextKey] = nextMatches;
    }
  } else if (roundKey === 'FINAL' && winners.length > 0) {
    cupObj.winner = winners[0];
  }
}

function _advanceForeignCupForDay(cupObj, dayIndex, syncAll = false, playerIndex = null, compKey = null) {
  if (!cupObj || !cupObj.rounds) return;
  const offsets = cupObj.roundOffsets || FOREIGN_CUP_ROUND_OFFSETS;
  for (const rk of FOREIGN_CUP_ROUND_KEYS) {
    const targetOff = typeof offsets[rk] === 'number' ? offsets[rk] : FOREIGN_CUP_ROUND_OFFSETS[rk];
    if (!syncAll && dayIndex < targetOff) break;
    const list = cupObj.rounds[rk];
    if (Array.isArray(list) && list.length > 0 && list.some(m => m && !m.played)) {
      _advanceForeignCupRound(cupObj, rk, playerIndex, compKey);
    }
  }
}

function ensureForeignLeaguesInitialized(forceResetStats = false) {
  if (typeof gameState === 'undefined' || !gameState) return null;
  if (!gameState.foreignLeagues || typeof gameState.foreignLeagues !== 'object') {
    gameState.foreignLeagues = {};
  }
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const seasonYear = (Array.isArray(gameState.calendar) && gameState.calendar[0] && typeof gameState.calendar[0].year === 'number')
    ? gameState.calendar[0].year
    : (2025 + (gameState.season || 1));

  if (gameState.foreignLeagues[activeCC]) {
    delete gameState.foreignLeagues[activeCC];
  }

  for (const cc of FOREIGN_BIG5_COUNTRY_CODES) {
    if (cc === activeCC) continue;
    const divKeys = getForeignLeagueDivKeys(cc);
    let entry = gameState.foreignLeagues[cc];
    const needFresh = !entry || !entry.d1 || !Array.isArray(entry.d1.clubs) || entry.d1.clubs.length < 2
      || !entry.d2 || !Array.isArray(entry.d2.clubs) || entry.d2.clubs.length < 2;

    if (needFresh) {
      const nextEntry = {
        seasonYear,
        lastSeasonD1Order: (entry && Array.isArray(entry.lastSeasonD1Order)) ? entry.lastSeasonD1Order : null,
        lastPromotionRelegation: (entry && entry.lastPromotionRelegation) ? entry.lastPromotionRelegation : null
      };
      for (const dk of divKeys) {
        nextEntry[dk] = _buildForeignDivObject(seasonYear, cc, dk, getCountryDivDefinitions(cc, dk));
      }
      nextEntry.cup = _buildForeignCupObject(cc, nextEntry.d1.clubs, nextEntry.d2.clubs);
      nextEntry.leagueCup = _buildForeignLeagueCupObject(cc, nextEntry.d1.clubs, nextEntry.d2.clubs);
      entry = nextEntry;
      gameState.foreignLeagues[cc] = entry;
    } else if (forceResetStats || entry.seasonYear !== seasonYear) {
      entry.seasonYear = seasonYear;
      for (const dk of divKeys) {
        const divObj = entry[dk];
        if (!divObj || !Array.isArray(divObj.clubs) || divObj.clubs.length < 2) {
          entry[dk] = _buildForeignDivObject(seasonYear, cc, dk, getCountryDivDefinitions(cc, dk));
          continue;
        }
        divObj.clubs.forEach(c => {
          c.division = dk;
          c.played = 0; c.won = 0; c.drawn = 0; c.lost = 0;
          c.gf = 0; c.ga = 0; c.gd = 0; c.pts = 0;
          c.prevRank = null; c.recentForm = []; c.seasonTeamStats = {};
        });
        divObj.currentWeek = 0;
        const rounds = Math.max(2, (divObj.clubs.length - 1) * 2);
        divObj.matchdayOffsets = _computeForeignDivOffsets(seasonYear, cc, dk, rounds);
        divObj.schedule = _buildLightweightSchedule(divObj.clubs);
      }
      entry.cup = _buildForeignCupObject(cc, entry.d1.clubs, entry.d2.clubs);
      entry.leagueCup = _buildForeignLeagueCupObject(cc, entry.d1.clubs, entry.d2.clubs);
    } else {
      const curDayIdx = (typeof gameState.currentDayIndex === 'number' && gameState.currentDayIndex > 0)
        ? gameState.currentDayIndex
        : -1;
      const shouldCatchUpAddedDiv = curDayIdx >= 0 && (entry.d1.currentWeek || 0) > 0;
      for (const dk of divKeys) {
        let divObj = entry[dk];
        if (!divObj || !Array.isArray(divObj.clubs) || divObj.clubs.length < 2) {
          divObj = _buildForeignDivObject(seasonYear, cc, dk, getCountryDivDefinitions(cc, dk));
          entry[dk] = divObj;
          if (shouldCatchUpAddedDiv) {
            let expectedW = 0;
            for (let i = 0; i < divObj.matchdayOffsets.length; i++) {
              if (divObj.matchdayOffsets[i] <= curDayIdx) expectedW++;
              else break;
            }
            const targetW = Math.min(divObj.schedule.length, expectedW);
            const pIdx = _buildForeignClubPlayersIndex();
            let guard = 0;
            while ((divObj.currentWeek || 0) < targetW && guard < 60) {
              guard++;
              _advanceForeignDivOneWeek(divObj, pIdx, `foreign:${cc}:${dk}`);
            }
          }
          continue;
        }
        const rounds = Math.max(2, (divObj.clubs.length - 1) * 2);
        if (!Array.isArray(divObj.matchdayOffsets) || divObj.matchdayOffsets.length === 0) {
          divObj.matchdayOffsets = _computeForeignDivOffsets(seasonYear, cc, dk, rounds);
        }
        if (!Array.isArray(divObj.schedule) || divObj.schedule.length === 0) {
          divObj.schedule = _buildLightweightSchedule(divObj.clubs);
        }
      }
      if (!entry.cup || !entry.cup.rounds) {
        entry.cup = _buildForeignCupObject(cc, entry.d1.clubs, entry.d2.clubs);
      } else if (cc === 'ENG' && (entry.cup.shortCode === 'N-CUP' || entry.cup.name === 'ナショナル・カップ')) {
        entry.cup.name = 'イングランド・カップ';
        entry.cup.enName = 'ENGLAND CUP';
        entry.cup.shortCode = 'E-CUP';
      }
      const cCfgLc = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(cc) : null;
      if (cCfgLc ? Boolean(cCfgLc.hasLeagueCup) : cc === 'ENG') {
        if (!entry.leagueCup || !entry.leagueCup.rounds) {
          entry.leagueCup = _buildForeignLeagueCupObject(cc, entry.d1.clubs, entry.d2.clubs);
          if (curDayIdx >= 0 && entry.leagueCup) {
            _advanceForeignCupForDay(entry.leagueCup, curDayIdx, false, _buildForeignClubPlayersIndex(), `foreign:${cc}:lcup`);
          }
        } else if (entry.leagueCup.name === 'リーグ・トロフィー' || entry.leagueCup.name === 'リーグトロフィー' || entry.leagueCup.enName === 'LEAGUE TROPHY') {
          entry.leagueCup.name = 'リーグ・カップ';
          entry.leagueCup.enName = 'LEAGUE CUP';
        }
      }
    }
  }
  return gameState.foreignLeagues;
}

function advanceForeignLeaguesForDay(dayIndex) {
  if (typeof gameState === 'undefined' || !gameState || typeof dayIndex !== 'number' || dayIndex < 0) return;
  const flMap = ensureForeignLeaguesInitialized(false);
  if (!flMap) return;
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  let sharedPlayerIndex = null;

  for (const cc of FOREIGN_BIG5_COUNTRY_CODES) {
    if (cc === activeCC) continue;
    const entry = flMap[cc];
    if (!entry) continue;
    for (const dk of getForeignLeagueDivKeys(cc)) {
      const divObj = entry[dk];
      if (!divObj || !Array.isArray(divObj.matchdayOffsets) || !Array.isArray(divObj.schedule)) continue;
      let expectedW = 0;
      for (let i = 0; i < divObj.matchdayOffsets.length; i++) {
        if (divObj.matchdayOffsets[i] <= dayIndex) expectedW++;
        else break;
      }
      const targetW = Math.min(divObj.schedule.length, expectedW);
      let guard = 0;
      while ((divObj.currentWeek || 0) < targetW && guard < 60) {
        guard++;
        if (!sharedPlayerIndex) sharedPlayerIndex = _buildForeignClubPlayersIndex();
        _advanceForeignDivOneWeek(divObj, sharedPlayerIndex, `foreign:${cc}:${dk}`);
      }
    }
    if (entry.cup) {
      _advanceForeignCupForDay(entry.cup, dayIndex, false, sharedPlayerIndex, `foreign:${cc}:cup`);
    }
    if (entry.leagueCup) {
      _advanceForeignCupForDay(entry.leagueCup, dayIndex, false, sharedPlayerIndex, `foreign:${cc}:lcup`);
    }
  }
}

function syncForeignLeaguesToSeasonEnd() {
  if (typeof gameState === 'undefined' || !gameState) return;
  const flMap = ensureForeignLeaguesInitialized(false);
  if (!flMap) return;
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  let sharedPlayerIndex = null;

  for (const cc of FOREIGN_BIG5_COUNTRY_CODES) {
    if (cc === activeCC) continue;
    const entry = flMap[cc];
    if (!entry) continue;
    for (const dk of getForeignLeagueDivKeys(cc)) {
      const divObj = entry[dk];
      if (!divObj || !Array.isArray(divObj.schedule)) continue;
      let guard = 0;
      while ((divObj.currentWeek || 0) < divObj.schedule.length && guard < 60) {
        guard++;
        if (!sharedPlayerIndex) sharedPlayerIndex = _buildForeignClubPlayersIndex();
        _advanceForeignDivOneWeek(divObj, sharedPlayerIndex, `foreign:${cc}:${dk}`);
      }
    }
    if (entry.cup) {
      if (!sharedPlayerIndex) sharedPlayerIndex = _buildForeignClubPlayersIndex();
      _advanceForeignCupForDay(entry.cup, 999, true, sharedPlayerIndex, `foreign:${cc}:cup`);
    }
    if (entry.leagueCup) {
      if (!sharedPlayerIndex) sharedPlayerIndex = _buildForeignClubPlayersIndex();
      _advanceForeignCupForDay(entry.leagueCup, 999, true, sharedPlayerIndex, `foreign:${cc}:lcup`);
    }
    if (entry.d1 && Array.isArray(entry.d1.clubs)) {
      entry.lastSeasonD1Order = _sortForeignClubs(entry.d1.clubs).map(c => c.id);
    }
  }
}

function evaluateForeignLeaguesPromotionAndRelegation() {
  if (typeof gameState === 'undefined' || !gameState) return;
  syncForeignLeaguesToSeasonEnd();
  const flMap = gameState.foreignLeagues;
  if (!flMap) return;
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';

  const runLightPromoPo = (sortedList, autoCount) => {
    const poPool = sortedList.slice(autoCount, autoCount + 4);
    if (poPool.length >= 4) {
      const sf1 = _simLightweightForeignMatch(poPool[0], poPool[3]);
      const w1 = sf1.homeScore >= sf1.awayScore ? poPool[0] : poPool[3];
      const sf2 = _simLightweightForeignMatch(poPool[1], poPool[2]);
      const w2 = sf2.homeScore >= sf2.awayScore ? poPool[1] : poPool[2];
      const fin = _simLightweightForeignMatch(w1, w2);
      return fin.homeScore >= fin.awayScore ? w1 : w2;
    }
    return sortedList[autoCount] || null;
  };

  for (const cc of FOREIGN_BIG5_COUNTRY_CODES) {
    if (cc === activeCC) continue;
    const entry = flMap[cc];
    if (!entry || !entry.d1 || !entry.d2) continue;
    if (entry.pendingPromotionRelegation && entry.pendingPromotionRelegation.seasonYear === entry.seasonYear) {
      continue;
    }

    const cfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(cc) : null;
    const useRelegationPlayoff = Boolean(cfg && cfg.relegationPlayoff);
    const d1Sorted = _sortForeignClubs(entry.d1.clubs);
    const d2Sorted = _sortForeignClubs(entry.d2.clubs);

    let relegated = [];
    let promoted = [];
    if (useRelegationPlayoff) {
      relegated = d1Sorted.slice(Math.max(0, d1Sorted.length - 2));
      promoted = d2Sorted.slice(0, 2);
      const d1PoClub = d1Sorted[d1Sorted.length - 3];
      const d2PoClub = d2Sorted[2];
      if (d1PoClub && d2PoClub) {
        const leg1 = _simLightweightForeignMatch(d1PoClub, d2PoClub);
        const leg2 = _simLightweightForeignMatch(d2PoClub, d1PoClub);
        const d1Agg = leg1.homeScore + leg2.awayScore;
        const d2Agg = leg1.awayScore + leg2.homeScore;
        const d2WonPo = d2Agg > d1Agg || (d2Agg === d1Agg && Math.random() < 0.45);
        if (d2WonPo) {
          relegated.push(d1PoClub);
          promoted.push(d2PoClub);
        }
      }
    } else {
      relegated = d1Sorted.slice(Math.max(0, d1Sorted.length - 3));
      promoted = [...d2Sorted.slice(0, 2), runLightPromoPo(d2Sorted, 2)].filter(Boolean);
    }

    const hasD3D4 = cc === 'ENG' && entry.d3 && Array.isArray(entry.d3.clubs) && entry.d3.clubs.length >= 2
      && entry.d4 && Array.isArray(entry.d4.clubs) && entry.d4.clubs.length >= 2;
    const d3Sorted = hasD3D4 ? _sortForeignClubs(entry.d3.clubs) : [];
    const d4Sorted = hasD3D4 ? _sortForeignClubs(entry.d4.clubs) : [];

    const d2Rel = hasD3D4 ? d2Sorted.slice(Math.max(0, d2Sorted.length - 3)) : [];
    const d3Pro = hasD3D4
      ? [...d3Sorted.slice(0, 2), runLightPromoPo(d3Sorted, 2)].filter(Boolean)
      : [];
    const d3Rel = hasD3D4 ? d3Sorted.slice(Math.max(0, d3Sorted.length - 4)) : [];
    const d4Pro = hasD3D4
      ? [...d4Sorted.slice(0, 3), runLightPromoPo(d4Sorted, 3)].filter(Boolean)
      : [];

    entry.pendingPromotionRelegation = {
      seasonYear: entry.seasonYear,
      d1_d2: {
        relegated: relegated.map(c => c.name),
        promoted: promoted.map(c => c.name),
        relegatedIds: relegated.map(c => c.id),
        promotedIds: promoted.map(c => c.id)
      },
      d2_d3: hasD3D4 ? {
        relegated: d2Rel.map(c => c.name),
        promoted: d3Pro.map(c => c.name),
        relegatedIds: d2Rel.map(c => c.id),
        promotedIds: d3Pro.map(c => c.id)
      } : null,
      d3_d4: hasD3D4 ? {
        relegated: d3Rel.map(c => c.name),
        promoted: d4Pro.map(c => c.name),
        relegatedIds: d3Rel.map(c => c.id),
        promotedIds: d4Pro.map(c => c.id)
      } : null
    };
  }
}

function processForeignLeaguesPromotionAndRelegation() {
  if (typeof gameState === 'undefined' || !gameState) return;
  evaluateForeignLeaguesPromotionAndRelegation();
  const flMap = gameState.foreignLeagues;
  if (!flMap) return;
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const nextSeasonYear = 2025 + (gameState.season || 1);

  for (const cc of FOREIGN_BIG5_COUNTRY_CODES) {
    if (cc === activeCC) continue;
    const entry = flMap[cc];
    if (!entry || !entry.d1 || !entry.d2) continue;

    const d1Sorted = _sortForeignClubs(entry.d1.clubs);
    const d2Sorted = _sortForeignClubs(entry.d2.clubs);

    entry.lastSeasonD1Order = d1Sorted.map(c => c.id);

    // 数十年単位で欧州の勢力図が変化するよう、成績・世代交代に応じて他国クラブの basePower を緩やかに動的変動
    d1Sorted.forEach((fc, idx) => {
      if (!fc || typeof fc.basePower !== 'number') return;
      const perfDelta = idx < 4 ? 1 : (idx >= d1Sorted.length - 4 ? -1 : 0);
      const cycleDelta = Math.floor(Math.random() * 3) - 1; // -1..+1
      const totalDelta = perfDelta + cycleDelta;
      fc.basePower = Math.max(60, Math.min(84, fc.basePower + totalDelta));
    });
    d2Sorted.forEach((fc, idx) => {
      if (!fc || typeof fc.basePower !== 'number') return;
      const perfDelta = idx < 3 ? 1 : (idx >= d2Sorted.length - 3 ? -1 : 0);
      const cycleDelta = Math.floor(Math.random() * 3) - 1;
      fc.basePower = Math.max(54, Math.min(72, fc.basePower + perfDelta + cycleDelta));
    });

    const hasD3D4 = cc === 'ENG' && entry.d3 && Array.isArray(entry.d3.clubs) && entry.d3.clubs.length >= 2
      && entry.d4 && Array.isArray(entry.d4.clubs) && entry.d4.clubs.length >= 2;
    const d3Sorted = hasD3D4 ? _sortForeignClubs(entry.d3.clubs) : [];
    const d4Sorted = hasD3D4 ? _sortForeignClubs(entry.d4.clubs) : [];

    const pending = entry.pendingPromotionRelegation;
    const pickByIds = (pool, ids) => {
      const idSet = new Set(ids || []);
      return pool.filter(c => c && idSet.has(c.id));
    };

    const relegated = (pending && pending.d1_d2) ? pickByIds(d1Sorted, pending.d1_d2.relegatedIds) : d1Sorted.slice(Math.max(0, d1Sorted.length - 3));
    const promoted = (pending && pending.d1_d2) ? pickByIds(d2Sorted, pending.d1_d2.promotedIds) : d2Sorted.slice(0, 3);
    const d2Rel = (hasD3D4 && pending && pending.d2_d3) ? pickByIds(d2Sorted, pending.d2_d3.relegatedIds) : [];
    const d3Pro = (hasD3D4 && pending && pending.d2_d3) ? pickByIds(d3Sorted, pending.d2_d3.promotedIds) : [];
    const d3Rel = (hasD3D4 && pending && pending.d3_d4) ? pickByIds(d3Sorted, pending.d3_d4.relegatedIds) : [];
    const d4Pro = (hasD3D4 && pending && pending.d3_d4) ? pickByIds(d4Sorted, pending.d3_d4.promotedIds) : [];

    const relIds = new Set(relegated.map(c => c.id));
    const proIds = new Set(promoted.map(c => c.id));
    const d2RelIds = new Set(d2Rel.map(c => c.id));
    const d3ProIds = new Set(d3Pro.map(c => c.id));
    const d3RelIds = new Set(d3Rel.map(c => c.id));
    const d4ProIds = new Set(d4Pro.map(c => c.id));

    const newD1 = [...d1Sorted.filter(c => !relIds.has(c.id)), ...promoted];
    const newD2 = [...d2Sorted.filter(c => !proIds.has(c.id) && !d2RelIds.has(c.id)), ...relegated, ...d3Pro];
    const newD3 = hasD3D4
      ? [...d3Sorted.filter(c => !d3ProIds.has(c.id) && !d3RelIds.has(c.id)), ...d2Rel, ...d4Pro]
      : [];
    const newD4 = hasD3D4
      ? [...d4Sorted.filter(c => !d4ProIds.has(c.id)), ...d3Rel]
      : [];

    const resetDivClubs = (list, dk) => {
      list.forEach(c => {
        c.division = dk;
        c.played = 0; c.won = 0; c.drawn = 0; c.lost = 0;
        c.gf = 0; c.ga = 0; c.gd = 0; c.pts = 0;
        c.prevRank = null; c.recentForm = []; c.seasonTeamStats = {};
      });
      const rounds = Math.max(2, (list.length - 1) * 2);
      return {
        currentWeek: 0,
        matchdayOffsets: _computeForeignDivOffsets(nextSeasonYear, cc, dk, rounds),
        clubs: list,
        schedule: _buildLightweightSchedule(list)
      };
    };

    entry.seasonYear = nextSeasonYear;
    entry.d1 = resetDivClubs(newD1, 'd1');
    entry.d2 = resetDivClubs(newD2, 'd2');
    if (hasD3D4) {
      entry.d3 = resetDivClubs(newD3, 'd3');
      entry.d4 = resetDivClubs(newD4, 'd4');
    }
    entry.cup = _buildForeignCupObject(cc, newD1, newD2);
    entry.leagueCup = _buildForeignLeagueCupObject(cc, newD1, newD2);
    delete entry.pendingPromotionRelegation;
    entry.lastPromotionRelegation = {
      promotedIds: Array.from(proIds),
      relegatedIds: Array.from(relIds),
      d1_d2: { promotedIds: Array.from(proIds), relegatedIds: Array.from(relIds) },
      d2_d3: hasD3D4 ? { promotedIds: Array.from(d3ProIds), relegatedIds: Array.from(d2RelIds) } : null,
      d3_d4: hasD3D4 ? { promotedIds: Array.from(d4ProIds), relegatedIds: Array.from(d3RelIds) } : null
    };
  }
  // 他国2部から1部へ昇格したクラブに選手がいない場合、昇格直後に自動補充する
  if (typeof generateEuropeanTransferList === 'function') {
    generateEuropeanTransferList(null, 1, { onlyMissingClubs: true });
  }
}

function snapshotActiveCountryToForeignLeague(prevCountry) {
  if (typeof gameState === 'undefined' || !gameState || !prevCountry) return;
  if (!gameState.foreignLeagues || typeof gameState.foreignLeagues !== 'object') {
    gameState.foreignLeagues = {};
  }
  const cc = String(prevCountry).toUpperCase();
  const seasonYear = (Array.isArray(gameState.calendar) && gameState.calendar[0] && typeof gameState.calendar[0].year === 'number')
    ? gameState.calendar[0].year
    : (2025 + (gameState.season || 1));

  const toLightClub = (c, dk) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName || '',
    country: c.country || cc,
    city: c.city || '',
    primaryColor: c.primaryColor || null,
    secondaryColor: c.secondaryColor || null,
    pattern: c.pattern || null,
    shape: c.shape || null,
    basePower: typeof c.basePower === 'number' ? c.basePower : (dk === 'd1' ? 70 : 63),
    division: dk,
    played: c.played || 0,
    won: c.won || 0,
    drawn: c.drawn || 0,
    lost: c.lost || 0,
    gf: c.gf || 0,
    ga: c.ga || 0,
    gd: c.gd || 0,
    pts: c.pts || 0,
    prevRank: c.prevRank || null,
    recentForm: Array.isArray(c.recentForm) ? c.recentForm.slice(-5) : []
  });

  const toLightSchedule = (sched, clubs) => {
    if (Array.isArray(sched) && sched.length > 0) {
      return sched.map(rnd => (Array.isArray(rnd) ? rnd.map(m => ({
        homeId: m.homeId,
        awayId: m.awayId,
        played: Boolean(m.played),
        homeScore: m.homeScore != null ? m.homeScore : null,
        awayScore: m.awayScore != null ? m.awayScore : null
      })) : []));
    }
    return _buildLightweightSchedule(clubs);
  };

  const prevPlayerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';
  const existingOffsets = gameState.divisionMatchdayOffsets || {};
  const compKeyMap = { d2: 'championship', d3: 'leagueOne', d4: 'leagueTwo' };
  const snapObj = {
    seasonYear,
    lastSeasonD1Order: Array.isArray(gameState.lastSeasonStandingsOrder) ? gameState.lastSeasonStandingsOrder.slice() : null,
    lastPromotionRelegation: null
  };

  for (const dk of getForeignLeagueDivKeys(cc)) {
    let rawClubs;
    let rawSched;
    if (dk === 'd1') {
      rawClubs = Array.isArray(gameState.clubs) ? gameState.clubs : [];
      rawSched = prevPlayerDiv === 'd1'
        ? gameState.schedule
        : (Array.isArray(gameState.d1BackgroundSchedule) && gameState.d1BackgroundSchedule.length > 0 ? gameState.d1BackgroundSchedule : null);
    } else {
      const compObj = gameState.competitions && gameState.competitions[compKeyMap[dk]];
      rawClubs = (compObj && Array.isArray(compObj.clubs))
        ? compObj.clubs
        : getCountryDivDefinitions(cc, dk);
      rawSched = prevPlayerDiv === dk
        ? gameState.schedule
        : (compObj ? compObj.schedule : null);
    }
    const lightClubs = rawClubs.map(c => toLightClub(c, dk));
    const playedW = lightClubs[0] ? (lightClubs[0].played || 0) : 0;
    const rounds = Math.max(2, (lightClubs.length - 1) * 2);
    snapObj[dk] = {
      currentWeek: playedW,
      matchdayOffsets: Array.isArray(existingOffsets[dk]) && existingOffsets[dk].length > 0
        ? existingOffsets[dk].slice()
        : _computeForeignDivOffsets(seasonYear, cc, dk, rounds),
      clubs: lightClubs,
      schedule: toLightSchedule(rawSched, lightClubs)
    };
  }
  snapObj.cup = _buildForeignCupObject(cc, snapObj.d1 ? snapObj.d1.clubs : [], snapObj.d2 ? snapObj.d2.clubs : []);
  snapObj.leagueCup = _buildForeignLeagueCupObject(cc, snapObj.d1 ? snapObj.d1.clubs : [], snapObj.d2 ? snapObj.d2.clubs : []);
  gameState.foreignLeagues[cc] = snapObj;
}

function advanceOtherDivisionsOnMatchday(dayOfWeek = 6, syncAllToEnd = false) {
  const playerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';

  if (syncAllToEnd && typeof syncForeignLeaguesToSeasonEnd === 'function') {
    syncForeignLeaguesToSeasonEnd();
  }

  // 通常進行時は正規 matchdayOffsets に基づく独立同時進行を優先（進みすぎ・2節暴走を防止）
  if (!syncAllToEnd && Array.isArray(gameState.calendar) && typeof gameState.currentDayIndex === 'number') {
    const curDay = gameState.calendar[gameState.currentDayIndex];
    const dayIdx = curDay && typeof curDay.dayIndex === 'number' ? curDay.dayIndex : gameState.currentDayIndex;
    if (advanceIndependentOtherDivisionsForDay(dayIdx)) {
      return;
    }
  }

  const d1MaxRounds = Array.isArray(gameState.clubs) && gameState.clubs.length >= 2
    ? (gameState.clubs.length - 1) * 2
    : 38;

  if (playerDiv !== 'd1' && typeof advanceFirstDivisionBackgroundWeek === 'function') {
    if (syncAllToEnd) {
      let guard = 0;
      while ((gameState.clubs && gameState.clubs[0] ? (gameState.clubs[0].played || 0) : d1MaxRounds) < d1MaxRounds && guard < 45) {
        guard++;
        advanceFirstDivisionBackgroundWeek();
      }
    } else {
      const pTotal = gameState.totalWeeks || 46;
      const pCur = gameState.currentWeek || 0;
      const targetD1 = Math.min(d1MaxRounds, Math.round((pCur / Math.max(1, pTotal)) * d1MaxRounds));
      let catchupGuardD1 = 0;
      while ((gameState.clubs && gameState.clubs[0] ? (gameState.clubs[0].played || 0) : d1MaxRounds) < targetD1 && catchupGuardD1 < 42) {
        catchupGuardD1++;
        advanceFirstDivisionBackgroundWeek();
      }
      if (pCur >= pTotal) {
        let guard = 0;
        while ((gameState.clubs && gameState.clubs[0] ? (gameState.clubs[0].played || 0) : d1MaxRounds) < d1MaxRounds && guard < 45) {
          guard++;
          advanceFirstDivisionBackgroundWeek();
        }
      }
    }
  }

  const lowerDefs = [
    { div: 'd2', key: 'championship' },
    { div: 'd3', key: 'leagueOne' },
    { div: 'd4', key: 'leagueTwo' }
  ];
  const pTotal = gameState.totalWeeks || (playerDiv === 'd1' ? d1MaxRounds : 46);
  const pCur = gameState.currentWeek || 0;

  for (const ld of lowerDefs) {
    if (ld.div === playerDiv) continue;
    const comp = gameState.competitions && gameState.competitions[ld.key];
    if (!comp || !Array.isArray(comp.schedule)) continue;
    const maxW = comp.schedule.length || 46;
    if (syncAllToEnd || pCur >= pTotal) {
      let guard = 0;
      while ((comp.currentWeek || 0) < maxW && guard < 55) {
        guard++;
        advanceLowerDivisionWeek(ld.key, ld.div);
      }
    } else {
      const targetW = Math.min(maxW, Math.round((pCur / Math.max(1, pTotal)) * maxW));
      let catchupGuardLower = 0;
      while ((comp.currentWeek || 0) < targetW && catchupGuardLower < 50) {
        catchupGuardLower++;
        advanceLowerDivisionWeek(ld.key, ld.div);
      }
    }
  }
}

function createKnockoutPairMatch(homeClub, awayClub, isTwoLeg = false) {
  return {
    homeId: homeClub.id,
    awayId: awayClub.id,
    homeClub: homeClub,
    awayClub: awayClub,
    isTwoLeg: Boolean(isTwoLeg),
    leg1: isTwoLeg ? {
      played: false,
      homeId: homeClub.id,
      awayId: awayClub.id,
      homeScore: null,
      awayScore: null
    } : null,
    leg2: isTwoLeg ? {
      played: false,
      homeId: awayClub.id,
      awayId: homeClub.id,
      homeScore: null,
      awayScore: null,
      ftHomeScore: null,
      ftAwayScore: null,
      isExtraTime: false,
      pkHome: null,
      pkAway: null,
      pkHistory: []
    } : null,
    aggHome: null,
    aggAway: null,
    homeScore: null,
    awayScore: null,
    ftHomeScore: null,
    ftAwayScore: null,
    isExtraTime: false,
    pkHome: null,
    pkAway: null,
    pkHistory: [],
    winnerId: null,
    played: false
  };
}

// 国内2大カップ・決勝トーナメント対戦ペア生成（preserveOrder=true時はシャッフルせず順番通り固定）
function generateKnockoutRound(clubs, preserveOrder = false, isTwoLeg = false) {
  const pool = [...clubs];
  if (!preserveOrder) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }

  const matches = [];
  for (let i = 0; i < pool.length; i += 2) {
    if (pool[i] && pool[i + 1]) {
      matches.push(createKnockoutPairMatch(pool[i], pool[i + 1], isTwoLeg));
    }
  }
  return matches;
}

function isFixedBracketCompetition(comp) {
  return Boolean(comp && (['ECT', 'EPC', 'ECS'].includes(comp.shortCode) || comp.isFixedBracket));
}

function initLeagueTrophyCup() {
  const d3Clubs = (gameState.competitions && gameState.competitions.leagueOne && Array.isArray(gameState.competitions.leagueOne.clubs))
    ? gameState.competitions.leagueOne.clubs
    : (typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_ONE_CLUBS_DEFINITIONS.map(c => ({ ...c, division: 'd3' })) : []);
  const d4Clubs = (gameState.competitions && gameState.competitions.leagueTwo && Array.isArray(gameState.competitions.leagueTwo.clubs))
    ? gameState.competitions.leagueTwo.clubs
    : (typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_TWO_CLUBS_DEFINITIONS.map(c => ({ ...c, division: 'd4' })) : []);
  // D3上位16クラブはR32シード、D4全24 + D3残り8 = 32クラブがR1参戦（48クラブ制・欧州枠なし）
  const d3Upper16 = d3Clubs.slice(0, 16);
  const d3Lower8 = d3Clubs.slice(16, 24);
  const eftR1Pool = [...d4Clubs, ...d3Lower8];
  const compObj = {
    name: 'フットボール・トロフィー',
    enName: 'FOOTBALL TROPHY',
    shortCode: 'EFT',
    isEftSeeded: true,
    seedClubIds: d3Upper16.map(c => c.id),
    currentRoundKey: eftR1Pool.length >= 2 ? 'R1' : 'R32',
    rounds: {
      R1: eftR1Pool.length >= 2 ? generateKnockoutRound(eftR1Pool) : [],
      R32: [],
      R16: [],
      QF: [],
      SF: [],
      FINAL: []
    },
    winner: null,
    prizeMoney: 1500 // £1.5M
  };
  if (gameState.competitions) {
    gameState.competitions.leagueTrophy = compObj;
  }
  return compObj;
}

function buildRegionalCupClubs(countryCode = 'ESP', count = 22) {
  const cc = String(countryCode || 'ESP').toUpperCase();
  const presets = {
    ESP: {
      pfx: 'es_reg_', city: 'スペイン',
      names: ['ムルシア R', 'レクレアティボ B', 'ポンフェラディーナ B', 'タラゴナ R', 'サバデル B', 'ルーゴ R', 'アルコルコン Y', 'イビサ S', 'フエンラブラダ B', 'ログロニェス R', 'バダホス K', 'メリダ K', 'セウタ W', 'アンテケラ G', 'アルヘシラス R', 'クルトゥラル W', 'アモレビエタ B', 'イルン W', 'オウレンセ B', 'サモラ R', 'タラソナ R', 'マルベージャ W']
    },
    ITA: {
      pfx: 'it_reg_', city: 'イタリア',
      names: ['ヴィチェンツァ R', 'パドヴァ W', 'トリエスティーナ R', 'ペスカーラ B', 'ペルージャ R', 'テルナーナ R', 'カターニア B', 'アヴェッリーノ G', 'ベネヴェント Y', 'フォッジャ R', 'クロトーネ R', 'リミニ W', 'アレッツォ M', 'アスコリ K', 'プロヴェルチェッリ W', 'ノヴァーラ B', 'フェラルピサロ G', 'レッコ B', 'トレント Y', 'ルッケーゼ R', 'ピストイエーゼ O', 'メッシーナ Y', 'ターラント R', 'ポテンツァ R']
    },
    GER: {
      pfx: 'de_reg_', city: 'ドイツ',
      names: ['ドレスデン Y', 'ロストック B', '1860ミュンヘン B', 'ビーレフェルト B', 'インゴルシュタット K', 'オスナブリュック V', 'ザールブリュッケン B', 'エッセン R', 'アーヘン Y', 'コットブス R', 'ヴィースバーデン R', 'ザントハウゼン W', 'アウエ V', 'ウンターハヒンク R', 'フェール W', 'マンハイム B', 'デュイスブルク B', 'ハレ R', 'リューベック G', 'イエナ B', 'エアフルト R', 'ケムニッツ S', 'キッカーズ R', 'ヴュルツブルク R', 'バイロイト Y', 'オッフェンバッハ R', 'ホムブルク G', 'トリーア B']
    },
    FRA: {
      pfx: 'fr_reg_', city: 'フランス',
      names: ['ソショー Y', 'ディジョン R', 'ナンシー R', 'ヴァランシエンヌ R', 'ニーム R', 'ルマン R', 'ルアン R', 'オルレアン Y', 'シャトールー B', 'ブールジュ R', 'コンカルノー B', 'ケヴィイー R', 'ヴェルサイユ B', 'ヴィルフランシュ B', 'ブローニュ R', 'パリ13 G', 'ニオール B', 'ショレ R', 'エヴルー Y', 'カンヌ R', 'トゥーロン Y', 'セダン G', 'ルピュイ S', 'アヴランシュ B', 'エピナル Y', 'サンブリユー Y', 'マルティグ B', 'ボルドー B']
    }
  };
  const p = presets[cc] || presets.ESP;
  const out = [];
  for (let idx = 0; idx < count; idx++) {
    const name = p.names[idx] || `${p.city}地域 ${idx + 1}`;
    out.push({
      id: `${p.pfx}${String(idx + 1).padStart(2, '0')}`,
      name,
      shortName: `R${String(idx + 1).padStart(2, '0')}`,
      city: p.city,
      country: cc,
      division: 'regional',
      primaryColor: idx % 2 === 0 ? '#C8102E' : '#0055A5',
      secondaryColor: '#FFFFFF',
      pattern: 'stripes-vertical',
      shape: 'shield',
      basePower: 47 + (idx % 4)
    });
  }
  return out;
}

function buildSpanishRegionalCupClubs(count = 22) {
  return buildRegionalCupClubs('ESP', count);
}

function initDomesticCups() {
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const p1Clubs = gameState.clubs || [];
  if (activeCC !== 'ENG') {
    const cfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
    const d2Defs = getCountryD2Definitions(activeCC);
    const d2Clubs = (gameState.competitions && gameState.competitions.championship && Array.isArray(gameState.competitions.championship.clubs))
      ? gameState.competitions.championship.clubs
      : d2Defs.map(c => ({ ...c, division: 'd2' }));
    const regNeed = Math.max(0, 64 - p1Clubs.length - d2Clubs.length);
    const pool64 = [...p1Clubs, ...d2Clubs, ...buildRegionalCupClubs(activeCC, regNeed)].slice(0, 64);
    const cupName = (cfg && cfg.domesticCupName) || 'イングランド・カップ';
    const cupEnName = (cfg && cfg.domesticCupEnName) || `${activeCC} CUP`;
    const cupCode = (cfg && cfg.domesticCupCode) || 'S-CUP';
    gameState.competitions.leagueCup = null;
    gameState.competitions.leagueTrophy = null;
    gameState.competitions.nationalCup = {
      name: cupName,
      enName: cupEnName,
      shortCode: cupCode,
      country: activeCC,
      is64ClubCup: true,
      participants: pool64,
      currentRoundKey: 'R64',
      rounds: {
        R64: generateKnockoutRound(pool64),
        R32: [],
        R16: [],
        QF: [],
        SF: [],
        FINAL: []
      },
      winner: null,
      prizeMoney: 15000
    };
    return;
  }
  const d3Clubs = (gameState.competitions && gameState.competitions.leagueOne && Array.isArray(gameState.competitions.leagueOne.clubs))
    ? gameState.competitions.leagueOne.clubs
    : (typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_ONE_CLUBS_DEFINITIONS.map(c => ({ ...c, division: 'd3' })) : []);
  const d4Clubs = (gameState.competitions && gameState.competitions.leagueTwo && Array.isArray(gameState.competitions.leagueTwo.clubs))
    ? gameState.competitions.leagueTwo.clubs
    : (typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_TWO_CLUBS_DEFINITIONS.map(c => ({ ...c, division: 'd4' })) : []);

  // R1（1回戦）: D3(24) + D4(24) = 48クラブ（24試合）
  // R2（2回戦）: R1勝者(24) + D2(24) = 48クラブ（24試合）
  // R3（3回戦）: R2勝者(24) = 24クラブ（12試合）
  // R32（4回戦）: R3勝者(12) + D1(20) = 32クラブ（16試合）-> R16 -> QF -> SF -> FINAL
  const r1Pool = [...d3Clubs, ...d4Clubs];

  // リーグ・カップ（L-CUP: 全92クラブ 3段階シード制）: 優勝特典: 賞金 + ECS出場権
  gameState.competitions.leagueCup = {
    name: 'リーグ・カップ',
    enName: 'LEAGUE CUP',
    shortCode: 'L-CUP',
    is92ClubSeeded: true,
    currentRoundKey: r1Pool.length >= 2 ? 'R1' : 'R32',
    rounds: {
      R1: r1Pool.length >= 2 ? generateKnockoutRound(r1Pool) : [],
      R2: [],
      R3: [],
      R32: r1Pool.length >= 2 ? [] : generateKnockoutRound(p1Clubs),
      R16: [],
      QF: [],
      SF: [],
      FINAL: []
    },
    winner: null,
    prizeMoney: 10000 // £10.0M
  };

  // イングランド・カップ（E-CUP: 全92クラブ 3段階シード制）: 優勝特典: 高額賞金 + EPC出場権
  gameState.competitions.nationalCup = {
    name: 'イングランド・カップ',
    enName: 'ENGLAND CUP',
    shortCode: 'E-CUP',
    is92ClubSeeded: true,
    currentRoundKey: r1Pool.length >= 2 ? 'R1' : 'R32',
    rounds: {
      R1: r1Pool.length >= 2 ? generateKnockoutRound(r1Pool) : [],
      R2: [],
      R3: [],
      R32: r1Pool.length >= 2 ? [] : generateKnockoutRound(p1Clubs),
      R16: [],
      QF: [],
      SF: [],
      FINAL: []
    },
    winner: null,
    prizeMoney: 15000 // £15.0M
  };

  // フットボール・トロフィー（EFT: 3部・4部全48クラブ限定カップ・欧州出場権なし）
  initLeagueTrophyCup();
}

// ==========================================
// 4. 欧州3大カップ戦（CL / EL / ECL 各36チーム・新スイス方式）
// ==========================================

/**
 * 欧州全120クラブから前季順位・カップ結果に基づきECT(36), EPC(36), ECS(36)の計108枠へ自動エントリー
 */
function selectEuropeanCompetitionEntries() {
  const savedOrder = Array.isArray(gameState.lastSeasonStandingsOrder) ? gameState.lastSeasonStandingsOrder : null;
  const rankMap = new Map();
  if (savedOrder && savedOrder.length > 0) {
    savedOrder.forEach((id, idx) => rankMap.set(id, idx));
  }

  const premClubs = [...(gameState.clubs || [])].sort((a, b) => {
    if (rankMap.size > 0) {
      const rA = rankMap.has(a.id) ? rankMap.get(a.id) : 99;
      const rB = rankMap.has(b.id) ? rankMap.get(b.id) : 99;
      if (rA !== rB) return rA - rB;
    }
    const ptsDiff = (b.pts || 0) - (a.pts || 0);
    if (ptsDiff !== 0) return ptsDiff;
    const gdDiff = (b.gd || 0) - (a.gd || 0);
    if (gdDiff !== 0) return gdDiff;
    return (a.targetRank || 10) - (b.targetRank || 10);
  });

  const activeCountry = typeof getActiveCountry === 'function'
    ? getActiveCountry()
    : ((typeof gameState !== 'undefined' && gameState && gameState.activeCountry) || 'ENG');
  const countryCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCountry) : null;
  const hasLeagueCup = countryCfg ? Boolean(countryCfg.hasLeagueCup) : (activeCountry === 'ENG');

  const defaultD2Defs = getCountryD2Definitions(activeCountry);
  const p2Clubs = [...((gameState.competitions && gameState.competitions.championship && gameState.competitions.championship.clubs) || defaultD2Defs)]
    .sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.basePower || 60) - (a.basePower || 60));
  const p3Clubs = activeCountry === 'ENG'
    ? [...((gameState.competitions && gameState.competitions.leagueOne && gameState.competitions.leagueOne.clubs) || (typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_ONE_CLUBS_DEFINITIONS : []))]
        .sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.basePower || 61) - (a.basePower || 61))
    : [];
  const p4Clubs = activeCountry === 'ENG'
    ? [...((gameState.competitions && gameState.competitions.leagueTwo && gameState.competitions.leagueTwo.clubs) || (typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_TWO_CLUBS_DEFINITIONS : []))]
        .sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.basePower || 53) - (a.basePower || 53))
    : [];

  const resolveForeignOrderedD1 = (cc, fallbackDefs) => {
    const flEntry = (gameState.foreignLeagues && gameState.foreignLeagues[cc]) ? gameState.foreignLeagues[cc] : null;
    const d1Clubs = (flEntry && flEntry.d1 && Array.isArray(flEntry.d1.clubs) && flEntry.d1.clubs.length > 0)
      ? flEntry.d1.clubs
      : fallbackDefs;
    const savedOrder = (flEntry && Array.isArray(flEntry.lastSeasonD1Order) && flEntry.lastSeasonD1Order.length > 0)
      ? flEntry.lastSeasonD1Order
      : null;
    if (savedOrder) {
      const rankMap = new Map();
      savedOrder.forEach((id, idx) => rankMap.set(id, idx));
      const d2Clubs = (flEntry && flEntry.d2 && Array.isArray(flEntry.d2.clubs)) ? flEntry.d2.clubs : [];
      const allPool = [...d1Clubs, ...d2Clubs];
      const byId = new Map();
      allPool.forEach(c => { if (c && c.id) byId.set(c.id, c); });
      const ordered = [];
      savedOrder.forEach(id => {
        const c = byId.get(id);
        if (c) ordered.push(c);
      });
      d1Clubs.forEach(c => {
        if (c && !rankMap.has(c.id)) ordered.push(c);
      });
      if (ordered.length > 0) return ordered;
    }
    return [...d1Clubs].sort((a, b) => (b.basePower || 65) - (a.basePower || 65));
  };

  const engDefClubs = (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS))
    ? [...CLUB_DEFINITIONS].map(c => ({ ...c, country: 'ENG' }))
    : [];
  const foreignBigFiveLists = [
    { code: 'ENG', list: resolveForeignOrderedD1('ENG', engDefClubs) },
    { code: 'ESP', list: resolveForeignOrderedD1('ESP', SPAIN_CLUBS_DEFINITIONS) },
    { code: 'ITA', list: resolveForeignOrderedD1('ITA', ITALY_CLUBS_DEFINITIONS) },
    { code: 'GER', list: resolveForeignOrderedD1('GER', GERMANY_CLUBS_DEFINITIONS) },
    { code: 'FRA', list: resolveForeignOrderedD1('FRA', FRANCE_CLUBS_DEFINITIONS) }
  ].filter(x => x.code !== activeCountry).map(x => x.list);

  const otherClubs = [...OTHER_EURO_CLUBS_DEFINITIONS].sort((a, b) => b.basePower - a.basePower);

  const cupWinners = gameState.lastSeasonCupWinners || {};
  const allDomClubs = [...premClubs, ...p2Clubs, ...p3Clubs, ...p4Clubs];
  const findDomClub = (id) => id ? allDomClubs.find(c => c && c.id === id) : null;

  const usedIds = new Set();
  const takeUnique = (list, count) => {
    const out = [];
    for (const c of list) {
      if (out.length >= count) break;
      if (c && !usedIds.has(c.id)) {
        usedIds.add(c.id);
        out.push(c);
      }
    }
    return out;
  };

  // 1. ECT (36クラブ):
  //    - 自国: 1部1〜4位（4枠）＋ 前季ECT/EPC覇者が5位以下（未出場）なら追加枠を確保
  //    - 他4大リーグ: 各4枠（計16枠）
  //    - その他欧州（POR/NED/BEL/SCO/TUR等）: 残り枠（16枠、自国追加枠があればその分調整）
  const domCl = takeUnique(premClubs, 4);
  const ectHolder = findDomClub(cupWinners.championsCupId);
  if (ectHolder && !usedIds.has(ectHolder.id)) {
    usedIds.add(ectHolder.id);
    domCl.push(ectHolder);
  }
  const epcHolder = findDomClub(cupWinners.europaCupId);
  if (epcHolder && !usedIds.has(epcHolder.id)) {
    usedIds.add(epcHolder.id);
    domCl.push(epcHolder);
  }
  const foreignCl = foreignBigFiveLists.flatMap(list => takeUnique(list, 4));
  const otherClCount = Math.max(0, 36 - domCl.length - foreignCl.length);
  const clEntries = [
    ...domCl,
    ...foreignCl,
    ...takeUnique(otherClubs, otherClCount)
  ];

  // 2. EPC (36クラブ):
  //    - 自国: 国内カップ覇者（1枠）＋ 1部5位（未出場最上位1枠）の計2枠（重複時は6位へ繰り下げ）＋ 前季ECS覇者が未出場なら追加枠
  //    - 他4大リーグ: 各2枠（計8枠）
  //    - その他欧州: 残り枠（26枠、自国追加枠があればその分調整）
  const domEl = [];
  const natWinner = findDomClub(cupWinners.nationalCupId);
  if (natWinner && !usedIds.has(natWinner.id)) {
    usedIds.add(natWinner.id);
    domEl.push(natWinner);
  }
  const elRemainFromLeague = Math.max(0, 2 - domEl.length);
  if (elRemainFromLeague > 0) {
    domEl.push(...takeUnique(premClubs, elRemainFromLeague));
  }
  const ecsHolder = findDomClub(cupWinners.conferenceCupId);
  if (ecsHolder && !usedIds.has(ecsHolder.id)) {
    usedIds.add(ecsHolder.id);
    domEl.push(ecsHolder);
  }
  const foreignEl = foreignBigFiveLists.flatMap(list => takeUnique(list, 2));
  const otherElCount = Math.max(0, 36 - domEl.length - foreignEl.length);
  const elEntries = [
    ...domEl,
    ...foreignEl,
    ...takeUnique(otherClubs, otherElCount)
  ];

  // 3. ECS (36クラブ):
  //    - 自国: L-CUP保有国（ENG）はL-CUP覇者（重複時はリーグ未出場最上位へ繰り下げ）、非保有国（ESP等）はリーグ未出場最上位（通常6位・繰り下げ時7位）
  //    - 他4大リーグ: 各1枠（計4枠）
  //    - その他欧州: 残り枠（31枠）
  const domEcl = [];
  const lgcWinner = hasLeagueCup ? findDomClub(cupWinners.leagueCupId) : null;
  if (lgcWinner && !usedIds.has(lgcWinner.id)) {
    usedIds.add(lgcWinner.id);
    domEcl.push(lgcWinner);
  } else {
    domEcl.push(...takeUnique(premClubs, 1));
  }
  const foreignEcl = foreignBigFiveLists.flatMap(list => takeUnique(list, 1));
  const otherEclCount = Math.max(0, 36 - domEcl.length - foreignEcl.length);
  const eclEntries = [
    ...domEcl,
    ...foreignEcl,
    ...takeUnique(otherClubs, otherEclCount)
  ];

  return { clEntries, elEntries, eclEntries };
}

// 4ポット各9チーム・全36チームが各ポット2対戦（H1/A1）計8試合・重複なしで戦う確定済み8節基本テンプレート
const SWISS_36_BASE_ROUNDS = [
  [[7, 8], [14, 15], [23, 24], [1, 17], [5, 12], [20, 0], [2, 28], [3, 29], [33, 4], [35, 6], [25, 9], [10, 22], [16, 19], [11, 32], [13, 34], [31, 18], [21, 27], [30, 26]],
  [[5, 6], [11, 12], [20, 21], [30, 31], [2, 9], [3, 10], [7, 14], [4, 19], [29, 0], [1, 27], [8, 34], [13, 25], [22, 15], [23, 16], [35, 17], [18, 33], [28, 24], [26, 32]],
  [[8, 0], [10, 11], [13, 14], [18, 19], [21, 22], [33, 34], [12, 4], [15, 7], [25, 5], [26, 6], [30, 1], [31, 2], [32, 3], [24, 17], [27, 9], [16, 28], [20, 35], [23, 29]],
  [[0, 1], [2, 3], [4, 5], [24, 25], [18, 7], [19, 8], [6, 32], [9, 21], [11, 23], [14, 26], [28, 10], [30, 12], [31, 13], [15, 27], [34, 16], [17, 29], [33, 20], [35, 22]],
  [[0, 16], [6, 13], [1, 25], [22, 2], [23, 3], [24, 4], [5, 31], [27, 7], [28, 8], [26, 10], [15, 18], [17, 20], [9, 30], [29, 11], [12, 33], [14, 35], [32, 19], [34, 21]],
  [[15, 16], [17, 9], [27, 28], [32, 33], [4, 11], [14, 6], [21, 1], [2, 26], [3, 18], [7, 22], [8, 23], [0, 35], [34, 5], [19, 12], [20, 13], [10, 31], [24, 30], [29, 25]],
  [[1, 2], [3, 4], [6, 7], [9, 10], [19, 20], [25, 26], [29, 30], [31, 32], [34, 35], [17, 0], [13, 5], [16, 8], [18, 11], [12, 24], [21, 14], [33, 15], [22, 28], [27, 23]],
  [[12, 13], [16, 17], [22, 23], [26, 18], [28, 29], [35, 27], [9, 1], [10, 2], [11, 3], [8, 15], [0, 24], [5, 20], [6, 21], [4, 30], [7, 33], [32, 14], [19, 34], [25, 31]]
];

function shuffleArrayInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function resolveSwissClubAssociation(club) {
  if (!club) return 'OTHER';
  const raw = String(club.country || '').trim();
  const up = raw.toUpperCase();
  if (up) {
    if (up === 'スペイン') return 'ESP';
    if (up === 'イタリア') return 'ITA';
    if (up === 'ドイツ') return 'GER';
    if (up === 'フランス') return 'FRA';
    if (up === 'イングランド') return 'ENG';
    return up;
  }
  return 'ENG';
}


/**
 * 36チーム・6ポット(各6チーム)・6節（各ポット1戦、H3/A3）のベース対戦表を生成する
 * - Round 0: 同ポット内対戦 (0,1), (2,3), (4,5) -> 偶数H / 奇数A
 * - Round 1〜5: 6ポットの1-因子分解（全異ポット各1回）、偶数vs奇数ペアリングで全チーム厳密に H3/A3
 */
const SWISS_36_6MD_BASE_ROUNDS = (() => {
  const rounds = [];
  const r0 = [];
  for (let p = 0; p < 6; p++) {
    const base = p * 6;
    r0.push([base + 0, base + 1], [base + 2, base + 3], [base + 4, base + 5]);
  }
  rounds.push(r0);

  const potPairings = [
    [[0, 1], [2, 3], [4, 5]], // Round 1: 偶数H (+1H -> 偶数2H, 奇数0H)
    [[0, 2], [1, 4], [3, 5]], // Round 2: 偶数H (+1H -> 偶数3H, 奇数0H)
    [[0, 3], [1, 5], [2, 4]], // Round 3: 奇数H (+1H -> 偶数3H, 奇数1H)
    [[0, 4], [1, 3], [2, 5]], // Round 4: 奇数H (+1H -> 偶数3H, 奇数2H)
    [[0, 5], [1, 2], [3, 4]]  // Round 5: 奇数H (+1H -> 偶数3H, 奇数3H)
  ];
  for (let rIdx = 0; rIdx < potPairings.length; rIdx++) {
    const evenHosts = rIdx < 2;
    const round = [];
    for (const [pA, pB] of potPairings[rIdx]) {
      for (let k = 0; k < 6; k++) {
        const u = pA * 6 + k;
        const v = pB * 6 + ((k + 1) % 6);
        const uIsEven = (k % 2 === 0);
        if ((evenHosts && uIsEven) || (!evenHosts && !uIsEven)) {
          round.push([u, v]);
        } else {
          round.push([v, u]);
        }
      }
    }
    rounds.push(round);
  }
  return rounds;
})();

/**
 * 36チームのスイスリーグフェーズ対戦表（8節=4ポット×9 / 6節=6ポット×6）を「同国対戦0回・同一他リーグ最大2回（最小重複）」で最適生成する
 */
function buildProtectedSwissRounds(pots, numRounds = 8) {
  const isSixRounds = numRounds === 6;
  const baseRounds = isSixRounds ? SWISS_36_6MD_BASE_ROUNDS : SWISS_36_BASE_ROUNDS;
  const numPots = isSixRounds ? 6 : 4;
  const potSize = isSixRounds ? 6 : 9;
  const targetPerPot = isSixRounds ? 1 : 2;
  const roundCount = baseRounds.length;

  const adj = Array.from({ length: 36 }, () => []);
  for (const r of baseRounds) {
    for (const [h, a] of r) {
      adj[h].push(a);
      adj[a].push(h);
    }
  }

  let bestResult = null;
  let bestRankScore = Infinity;

  for (let attempt = 0; attempt < 3; attempt++) {
    const cMap = new Map();
    let cNext = 0;
    const slots = [];
    for (let p = 0; p < numPots; p++) {
      const potCopy = shuffleArrayInPlace([...pots[p]]);
      for (let k = 0; k < potSize; k++) {
        const club = potCopy[k];
        const assoc = resolveSwissClubAssociation(club);
        if (!cMap.has(assoc)) cMap.set(assoc, cNext++);
        slots.push({ club, cid: cMap.get(assoc), pot: p });
      }
    }
    const numC = Math.max(1, cNext);
    const slotCid = new Int32Array(36);
    for (let i = 0; i < 36; i++) slotCid[i] = slots[i].cid;

    const seen = new Int32Array(numC);
    const nodeCost = (u) => {
      const cu = slotCid[u];
      seen.fill(0);
      const nb = adj[u];
      for (let t = 0; t < roundCount; t++) seen[slotCid[nb[t]]]++;
      const sc = seen[cu];
      let over2 = 0;
      let pair2 = 0;
      for (let t = 0; t < roundCount; t++) {
        const cv = slotCid[nb[t]];
        if (cv === cu) continue;
        const cnt = seen[cv];
        if (cnt >= 3) {
          over2 += (cnt - 2);
          seen[cv] = 0;
        } else if (cnt === 2) {
          pair2++;
          seen[cv] = 0;
        }
      }
      return sc * 10000 + over2 * 500 + pair2;
    };

    // Phase 1: 同ポット内のスロットスワップで各ポット既定戦数ルールを保ったまま同国回避
    for (let step = 0; step < 5000; step++) {
      const p = (Math.random() * numPots) | 0;
      const i = p * potSize + ((Math.random() * potSize) | 0);
      const j = p * potSize + ((Math.random() * potSize) | 0);
      if (i === j || slotCid[i] === slotCid[j]) continue;

      const aff = [i, j];
      const ni = adj[i];
      const nj = adj[j];
      for (let t = 0; t < roundCount; t++) {
        if (ni[t] !== i && ni[t] !== j) aff.push(ni[t]);
        if (nj[t] !== i && nj[t] !== j && ni.indexOf(nj[t]) === -1) aff.push(nj[t]);
      }
      let before = 0;
      for (let k = 0; k < aff.length; k++) before += nodeCost(aff[k]);
      const tmp = slotCid[i];
      slotCid[i] = slotCid[j];
      slotCid[j] = tmp;
      let after = 0;
      for (let k = 0; k < aff.length; k++) after += nodeCost(aff[k]);

      if (after > before && !(step < 1500 && Math.random() < 0.03)) {
        slotCid[j] = slotCid[i];
        slotCid[i] = tmp;
      } else {
        const tc = slots[i];
        slots[i] = slots[j];
        slots[j] = tc;
      }
    }

    const roundPairs = baseRounds.map(r => r.map(([h, a]) => [h, a]));

    const evalGraph = () => {
      const oppSets = Array.from({ length: 36 }, () => new Set());
      const cCnt = Array.from({ length: 36 }, () => new Int32Array(numC));
      const potCnt = Array.from({ length: 36 }, () => new Int32Array(numPots));
      for (let r = 0; r < roundCount; r++) {
        for (const [h, a] of roundPairs[r]) {
          oppSets[h].add(a);
          oppSets[a].add(h);
          cCnt[h][slots[a].cid]++;
          cCnt[a][slots[h].cid]++;
          potCnt[h][slots[a].pot]++;
          potCnt[a][slots[h].pot]++;
        }
      }
      let sc = 0;
      let over2 = 0;
      let pair2 = 0;
      let potDiff = 0;
      for (let u = 0; u < 36; u++) {
        const cu = slots[u].cid;
        sc += cCnt[u][cu];
        for (let k = 0; k < numC; k++) {
          if (k === cu) continue;
          const cnt = cCnt[u][k];
          if (cnt >= 3) over2 += (cnt - 2);
          else if (cnt === 2) pair2++;
        }
        for (let p = 0; p < numPots; p++) potDiff += Math.abs(potCnt[u][p] - targetPerPot);
      }
      return { sc: sc / 2, over2, pair2, potDiff, oppSets, cCnt, potCnt };
    };

    let state = evalGraph();
    if (state.sc > 0 || state.over2 > 0) {
      const uScore = (u) => {
        const cu = slots[u].cid;
        const sc = state.cCnt[u][cu];
        let o2 = 0;
        let p2 = 0;
        for (let k = 0; k < numC; k++) {
          if (k === cu) continue;
          const cnt = state.cCnt[u][k];
          if (cnt >= 3) o2 += (cnt - 2);
          else if (cnt === 2) p2++;
        }
        let pd = 0;
        for (let p = 0; p < numPots; p++) pd += Math.abs(state.potCnt[u][p] - targetPerPot);
        return sc * 10000 + o2 * 1000 + pd * 20 + p2;
      };

      // Phase 2: 同節内の2-opt交換でH/A均等・重複なしを保ちつつ同国対戦を0にする
      for (let step = 0; step < 6000; step++) {
        if (state.sc === 0 && state.over2 === 0) break;
        const r = (Math.random() * roundCount) | 0;
        const m1 = (Math.random() * 18) | 0;
        const m2 = (Math.random() * 18) | 0;
        if (m1 === m2) continue;
        const [h1, a1] = roundPairs[r][m1];
        const [h2, a2] = roundPairs[r][m2];
        if (h1 === a2 || h2 === a1 || state.oppSets[h1].has(a2) || state.oppSets[h2].has(a1)) continue;

        const before = uScore(h1) + uScore(a1) + uScore(h2) + uScore(a2);
        state.cCnt[h1][slots[a1].cid]--; state.cCnt[h1][slots[a2].cid]++;
        state.cCnt[a1][slots[h1].cid]--; state.cCnt[a1][slots[h2].cid]++;
        state.cCnt[h2][slots[a2].cid]--; state.cCnt[h2][slots[a1].cid]++;
        state.cCnt[a2][slots[h2].cid]--; state.cCnt[a2][slots[h1].cid]++;
        state.potCnt[h1][slots[a1].pot]--; state.potCnt[h1][slots[a2].pot]++;
        state.potCnt[a1][slots[h1].pot]--; state.potCnt[a1][slots[h2].pot]++;
        state.potCnt[h2][slots[a2].pot]--; state.potCnt[h2][slots[a1].pot]++;
        state.potCnt[a2][slots[h2].pot]--; state.potCnt[a2][slots[h1].pot]++;
        const after = uScore(h1) + uScore(a1) + uScore(h2) + uScore(a2);

        if (after <= before) {
          roundPairs[r][m1] = [h1, a2];
          roundPairs[r][m2] = [h2, a1];
          state.oppSets[h1].delete(a1); state.oppSets[h1].add(a2);
          state.oppSets[a1].delete(h1); state.oppSets[a1].add(h2);
          state.oppSets[h2].delete(a2); state.oppSets[h2].add(a1);
          state.oppSets[a2].delete(h2); state.oppSets[a2].add(h1);
          if (step % 50 === 0) state = evalGraph();
        } else {
          state.cCnt[h1][slots[a1].cid]++; state.cCnt[h1][slots[a2].cid]--;
          state.cCnt[a1][slots[h1].cid]++; state.cCnt[a1][slots[h2].cid]--;
          state.cCnt[h2][slots[a2].cid]++; state.cCnt[h2][slots[a1].cid]--;
          state.cCnt[a2][slots[h2].cid]++; state.cCnt[a2][slots[h1].cid]--;
          state.potCnt[h1][slots[a1].pot]++; state.potCnt[h1][slots[a2].pot]--;
          state.potCnt[a1][slots[h1].pot]++; state.potCnt[a1][slots[h2].pot]--;
          state.potCnt[h2][slots[a2].pot]++; state.potCnt[h2][slots[a1].pot]--;
          state.potCnt[a2][slots[h2].pot]++; state.potCnt[a2][slots[h1].pot]--;
        }
      }
      state = evalGraph();
    }

    const rankScore = state.sc * 100000 + state.over2 * 5000 + state.potDiff * 10 + state.pair2;
    if (rankScore < bestRankScore) {
      bestRankScore = rankScore;
      bestResult = { slots, roundPairs };
    }
    if (state.sc === 0 && state.over2 === 0) break;
  }

  return bestResult;
}

/**
 * 36チームのスイス方式リーグフェーズ（ECT/EPC: 8試合・4ポット×9 / ECS: 6試合・6ポット×6）の対戦スケジュールをポット抽選生成
 */
function createSwissLeaguePhase(participants, compName, enName, shortCode, prizeMoney, leagueMatchCount = 8) {
  const targetMatchCount = leagueMatchCount === 6 ? 6 : 8;
  const clubs = participants.slice(0, 36).map(c => ({
    ...c,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    pts: 0
  }));

  // ポット分け（8節制: 4ポット×9チーム / 6節制: 6ポット×6チーム）
  const sortedByPower = [...clubs].sort((a, b) => (b.basePower || 75) - (a.basePower || 75));
  const numPots = targetMatchCount === 6 ? 6 : 4;
  const potSize = targetMatchCount === 6 ? 6 : 9;
  const pots = [];
  for (let p = 0; p < numPots; p++) {
    pots.push(sortedByPower.slice(p * potSize, (p + 1) * potSize));
  }

  // 全targetMatchCount節（Matchday 1〜8 または 1〜6）の対戦カードを同国対戦回避・同一リーグ重複抑止で抽選生成
  const leagueSchedule = [];
  if (clubs.length === 36 && pots.every(p => p.length === potSize)) {
    const { slots, roundPairs } = buildProtectedSwissRounds(pots, targetMatchCount);
    const roundIndices = Array.from({ length: targetMatchCount }, (_, i) => i);
    const roundOrder = shuffleArrayInPlace(roundIndices);
    for (const rIdx of roundOrder) {
      const pairs = roundPairs[rIdx];
      const matches = pairs.map(([hSlot, aSlot]) => {
        const hc = slots[hSlot].club;
        const ac = slots[aSlot].club;
        return {
          homeId: hc.id,
          awayId: ac.id,
          homeClub: hc,
          awayClub: ac,
          homeScore: null,
          awayScore: null,
          played: false
        };
      });
      leagueSchedule.push(matches);
    }
  } else {
    // 36クラブ未満のフォールバック（重複なしラウンドロビン・最大targetMatchCount節）
    const pool = shuffleArrayInPlace([...clubs]);
    if (pool.length % 2 === 1) pool.push(null);
    const total = pool.length;
    const roundsCount = Math.min(targetMatchCount, Math.max(0, total - 1));
    const fixed = pool[total - 1];
    let ring = pool.slice(0, total - 1);
    for (let round = 1; round <= targetMatchCount; round++) {
      if (round > roundsCount) break;
      const r = round - 1;
      const matches = [];
      const pushPair = (cA, cB) => {
        if (!cA || !cB) return;
        matches.push({
          homeId: cA.id,
          awayId: cB.id,
          homeClub: cA,
          awayClub: cB,
          homeScore: null,
          awayScore: null,
          played: false
        });
      };
      if (r % 2 === 0) pushPair(ring[0], fixed);
      else pushPair(fixed, ring[0]);
      for (let k = 1; k < total / 2; k++) {
        pushPair(ring[k], ring[total - 1 - k]);
      }
      leagueSchedule.push(matches);
      const half = Math.floor(total / 2);
      ring = [...ring.slice(half), ...ring.slice(0, half)];
    }
  }

  return {
    name: compName,
    enName,
    shortCode,
    phase: 'LEAGUE', // 'LEAGUE' -> 'PLAYOFF' -> 'KNOCKOUT'
    leagueMatchCount: targetMatchCount,
    currentMatchweek: 0, // 0 〜 targetMatchCount
    participants: clubs,
    pots,
    leagueSchedule,
    playoffs: [], // 9〜24位の進出プレーオフ
    rounds: {
      R16: [],
      QF: [],
      SF: [],
      FINAL: []
    },
    winner: null,
    prizeMoney
  };
}

function initEuropeanCups36() {
  const entries = selectEuropeanCompetitionEntries();
  gameState.competitions.championsCup = createSwissLeaguePhase(entries.clEntries, 'ユーロ・チャンピオンズ・トロフィー', 'EURO CHAMPIONS TROPHY', 'ECT', 30000, 8);
  gameState.competitions.europaCup = createSwissLeaguePhase(entries.elEntries, 'ユーロ・プレステージ・カップ', 'EURO PRESTIGE CUP', 'EPC', 18000, 8);
  gameState.competitions.conferenceCup = createSwissLeaguePhase(entries.eclEntries, 'ユーロ・カンファレンス・シールド', 'EURO CONFERENCE SHIELD', 'ECS', 10000, 6);
  if (typeof syncAllEuropeanCompetitionClubPlayers === 'function') {
    syncAllEuropeanCompetitionClubPlayers();
  }
}

/**
 * 欧州コンペ（ECT/EPC/ECS）およびプレシーズン杯の全参加クラブへ、
 * 自国リーグ正本または euroTransferList 正本からフルスカッド（同一オブジェクト参照）を一元紐付けする
 */
function syncAllEuropeanCompetitionClubPlayers() {
  if (typeof gameState === 'undefined' || !gameState || !gameState.competitions) return;
  const canonicalIdMap = { pre_madrid: 'es01', pre_bayern: 'de01', pre_milan: 'it01', pre_paris: 'fr01' };

  // 1. euroTransferList をクラブID別に索引化
  const euroByClub = new Map();
  if (Array.isArray(gameState.euroTransferList)) {
    for (const ep of gameState.euroTransferList) {
      if (!ep || ep.isRetired) continue;
      const cid = ep.euroClubId || ep.clubId;
      if (!cid) continue;
      if (!euroByClub.has(cid)) euroByClub.set(cid, []);
      euroByClub.get(cid).push(ep);
    }
  }

  // 2. 自国管理クラブをID別に索引化
  const domesticById = new Map();
  if (Array.isArray(gameState.clubs)) {
    gameState.clubs.forEach(c => { if (c && c.id) domesticById.set(c.id, c); });
  }
  ['championship', 'leagueOne', 'leagueTwo'].forEach(dk => {
    const arr = gameState.competitions[dk] && gameState.competitions[dk].clubs;
    if (Array.isArray(arr)) arr.forEach(c => { if (c && c.id) domesticById.set(c.id, c); });
  });

  const syncClubPlayers = (club) => {
    if (!club || !club.id) return;
    const lookupId = canonicalIdMap[club.id] || club.id;
    const dom = domesticById.get(lookupId);
    if (dom && Array.isArray(dom.players) && dom.players.length > 0) {
      club.players = dom.players;
      if (!club.formation && dom.formation) club.formation = dom.formation;
      return;
    }
    const euroList = euroByClub.get(lookupId);
    if (Array.isArray(euroList) && euroList.length > 0) {
      club.players = euroList.slice(0, 25);
      if (!club.formation) club.formation = '4-3-3';
      // 先発11名・ベンチ9名が未整理なら整列
      const starters = club.players.filter(p => p && p.isStarter && !p.isRetired);
      const benches = club.players.filter(p => p && !p.isStarter && p.isBench === true && !p.isRetired);
      if (starters.length !== 11 || benches.length === 0) {
        if (typeof normalizeForeignClubLineupFlags === 'function') {
          normalizeForeignClubLineupFlags(club.players);
        }
      }
    }
  };

  for (const ek of ['championsCup', 'europaCup', 'conferenceCup']) {
    const comp = gameState.competitions[ek];
    if (!comp) continue;
    if (Array.isArray(comp.participants)) comp.participants.forEach(syncClubPlayers);
    if (Array.isArray(comp.leagueSchedule)) {
      comp.leagueSchedule.forEach(round => {
        if (!Array.isArray(round)) return;
        round.forEach(m => {
          if (!m) return;
          if (m.homeClub) syncClubPlayers(m.homeClub);
          if (m.awayClub) syncClubPlayers(m.awayClub);
        });
      });
    }
    if (Array.isArray(comp.playoffs)) {
      comp.playoffs.forEach(m => {
        if (!m) return;
        if (m.homeClub) syncClubPlayers(m.homeClub);
        if (m.awayClub) syncClubPlayers(m.awayClub);
      });
    }
    if (comp.rounds && typeof comp.rounds === 'object') {
      Object.values(comp.rounds).forEach(arr => {
        if (!Array.isArray(arr)) return;
        arr.forEach(m => {
          if (!m) return;
          if (m.homeClub) syncClubPlayers(m.homeClub);
          if (m.awayClub) syncClubPlayers(m.awayClub);
        });
      });
    }
  }
  const pre = gameState.competitions.preseasonCup;
  if (pre) {
    if (Array.isArray(pre.participants)) pre.participants.forEach(syncClubPlayers);
    if (Array.isArray(pre.matches)) {
      pre.matches.forEach(m => {
        if (!m) return;
        if (m.homeClub) syncClubPlayers(m.homeClub);
        if (m.awayClub) syncClubPlayers(m.awayClub);
        if (m.otherHomeClub) syncClubPlayers(m.otherHomeClub);
        if (m.otherAwayClub) syncClubPlayers(m.otherAwayClub);
      });
    }
  }
}
if (typeof window !== 'undefined') {
  window.syncAllEuropeanCompetitionClubPlayers = syncAllEuropeanCompetitionClubPlayers;
}

// カレンダーにカップ戦＆欧州戦（全8試合リーグフェーズ＋PO＋決勝T）日程をマッピング
function injectCupMatchesIntoCalendar() {
  if (!gameState.calendar || gameState.calendar.length === 0) return;

  // プレイヤーが参加している欧州大会コード（ECT, EPC, ECS）の特定
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  let playerEuroCode = 'ECT';
  let playerEuroCompKey = 'championsCup';
  let playerHasEuro = false;
  if (gameState.competitions && playerClub) {
    for (const ek of ['championsCup', 'europaCup', 'conferenceCup']) {
      const comp = gameState.competitions[ek];
      if (comp && comp.participants && comp.participants.some(p => p.id === playerClub.id)) {
        playerEuroCode = comp.shortCode;
        playerEuroCompKey = ek;
        playerHasEuro = true;
        break;
      }
    }
  }
  const playerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : (gameState.playerDivision || 'd1');

  // 既存のカップ戦設定を一旦クリア
  gameState.calendar.forEach(d => {
    delete d.isCupMatchDay;
    delete d.cupCompType;
    delete d.cupRoundKey;
    delete d.cupLeg;
    delete d.euroMd;
    delete d.euroCompKeys;
    delete d.cupLabel;
    delete d.cupCode;
    delete d.preseasonRound;
    delete d.backgroundCupDraws;
    delete d.backgroundEuroSlots;
  });

  // 年度非依存スケジュールエンジン（calendar-rules.js）と同期
  let plannedCupSlots = Array.isArray(gameState._plannedCupSlots) ? gameState._plannedCupSlots : null;
  let plannedEarlyCupSlots = Array.isArray(gameState._plannedEarlyCupSlots) ? gameState._plannedEarlyCupSlots : null;
  let plannedEftSlots = Array.isArray(gameState._plannedEftSlots) ? gameState._plannedEftSlots : null;
  let plannedBgEuroLeagueSlots = Array.isArray(gameState._plannedBgEuroLeagueSlots) ? gameState._plannedBgEuroLeagueSlots : null;
  const seasonYear = gameState.calendar[0] ? gameState.calendar[0].year : (2025 + (gameState.season || 1));
  const targetRounds = gameState.totalWeeks || (Array.isArray(gameState.schedule) && gameState.schedule.length > 0 ? gameState.schedule.length : 38);
  const canResyncLeague = (gameState.currentWeek || 0) === 0 && gameState.calendar.every(d => !d.played);

  const activeCountry = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  if (typeof planSeasonSlots === 'function') {
    const needReplan = !plannedCupSlots || !plannedEarlyCupSlots || !plannedEftSlots || !plannedBgEuroLeagueSlots || gameState._plannedSeasonYear !== seasonYear || (canResyncLeague && (gameState._plannedEuroCompKey !== playerEuroCompKey || gameState._plannedPlayerDiv !== playerDiv || gameState._plannedPlayerHasEuro !== playerHasEuro || gameState._plannedCountryCode !== activeCountry));
    if (needReplan) {
      const cCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCountry) : null;
      const plan = planSeasonSlots(seasonYear, targetRounds, {
        countryCode: activeCountry,
        hasLeagueCup: cCfg ? Boolean(cCfg.hasLeagueCup) : (activeCountry === 'ENG'),
        hasEft: cCfg ? Boolean(cCfg.hasEft) : (activeCountry === 'ENG'),
        hasWinterBreak: cCfg ? Boolean(cCfg.hasWinterBreak) : (activeCountry !== 'ENG'),
        winterBreakStart: cCfg ? cCfg.winterBreakStart : null,
        winterBreakEnd: cCfg ? cCfg.winterBreakEnd : null,
        domesticCupCode: cCfg ? cCfg.domesticCupCode : undefined,
        playerEuroCompKey,
        playerDivision: playerDiv,
        playerHasEuro
      });
      plannedCupSlots = plan.cupSlots;
      plannedEarlyCupSlots = plan.earlyCupSlots || [];
      plannedEftSlots = plan.eftSlots || [];
      plannedBgEuroLeagueSlots = plan.backgroundEuroLeagueSlots || [];
      gameState._plannedCupSlots = plannedCupSlots;
      gameState._plannedEarlyCupSlots = plannedEarlyCupSlots;
      gameState._plannedEftSlots = plannedEftSlots;
      gameState._plannedBgEuroLeagueSlots = plannedBgEuroLeagueSlots;
      gameState._plannedEuroCompKey = playerEuroCompKey;
      gameState._plannedPlayerDiv = playerDiv;
      gameState._plannedPlayerHasEuro = playerHasEuro;
      gameState._plannedCountryCode = activeCountry;
      gameState._plannedSeasonYear = seasonYear;

      // プレイヤーの欧州大会（例: EPC/ECSの木曜開催）に合わせて週末リーグ日程を未消化時のみ再同期
      if (canResyncLeague && Array.isArray(gameState.schedule)) {
        const matchOffsetMap = new Map();
        plan.matchdayOffsets.forEach((off, idx) => matchOffsetMap.set(off, idx));
        const matchOffsetSet = new Set(plan.matchdayOffsets);
        gameState.calendar.forEach(d => {
          const matchIdx = matchOffsetMap.has(d.dayIndex) ? matchOffsetMap.get(d.dayIndex) : -1;
          const isMatchDay = matchIdx !== -1 && matchIdx < targetRounds;
          d.isMatchDay = isMatchDay;
          d.matchWeek = isMatchDay ? matchIdx + 1 : null;
          d.matchFixture = isMatchDay ? (gameState.schedule[matchIdx] || null) : null;
          d.isFestive = Boolean(isMatchDay && (d.dayIndex === plan.boxingOff || d.dayIndex === plan.newYearOff));
          if (isMatchDay) {
            d.eventType = 'match';
          } else if (d.isTransferDeadline) {
            d.eventType = 'deadline';
          } else if (d.isIntlBreak) {
            d.eventType = 'intl';
          } else if (matchOffsetSet.has(d.dayIndex - 1)) {
            d.eventType = 'recovery';
          } else {
            d.eventType = 'training';
          }
        });
      }
    }
  }

  if (Array.isArray(plannedCupSlots) && plannedCupSlots.length > 0) {
    // プレシーズン親善杯（WCT）・欧州戦・国内カップを計画スロットへ配置
    const preseasonScheduleList = plannedCupSlots.filter(s => s.compType === 'preseasonCup');
    const cupOtherSlots = plannedCupSlots.filter(s => s.compType !== 'preseasonCup');

    preseasonScheduleList.forEach((sc, idx) => {
      const targetDay = gameState.calendar[sc.dayIndex];
      if (targetDay && !targetDay.isMatchDay && !targetDay.isCupMatchDay && !targetDay.isIntlBreak && !targetDay.summerTournamentBlocked) {
        targetDay.isCupMatchDay = true;
        targetDay.cupCompType = 'preseasonCup';
        targetDay.preseasonRound = sc.preseasonRound || (idx + 1);
        targetDay.cupLabel = sc.label || (idx === 0 ? 'WCT 第1戦' : (idx === 1 ? 'WCT 第2戦' : 'WCT 決勝戦'));
        targetDay.cupCode = sc.code || 'WCT';
        targetDay.eventType = 'match';
      }
    });

    const isEuroCompType = (t) => t === 'euroLeaguePhase' || t === 'euroPlayoff' || t === 'championsCup' || t === 'europaCup' || t === 'conferenceCup';

    cupOtherSlots.forEach(sc => {
      const targetDay = gameState.calendar[sc.dayIndex];
      if (!targetDay) return;
      const isEuroSlot = isEuroCompType(sc.compType);
      const canPlaceOnDay = !targetDay.isMatchDay && !targetDay.isCupMatchDay && !targetDay.isIntlBreak && !targetDay.summerTournamentBlocked;
      // 万一の再注入時にも最低中2日を厳守
      const gapOk = (typeof isRestGapOk === 'function')
        ? !gameState.calendar.some(other => (other.isMatchDay || other.isCupMatchDay) && Math.abs(other.dayIndex - targetDay.dayIndex) < 3)
        : true;
      if (!canPlaceOnDay || !gapOk) {
        // プレイヤー不参加の欧州戦がリーグ/国内カップや中2日制限と衝突した場合は、欠落させず裏消化キューへ退避する
        if (isEuroSlot && !playerHasEuro) {
          if (!Array.isArray(targetDay.backgroundEuroSlots)) targetDay.backgroundEuroSlots = [];
          targetDay.backgroundEuroSlots.push({
            cupCompType: sc.compType,
            cupRoundKey: sc.roundKey || null,
            cupLeg: sc.cupLeg || null,
            euroMd: sc.euroMd || null,
            euroCompKeys: Array.isArray(sc.euroCompKeys) ? sc.euroCompKeys.slice() : null
          });
        }
        return;
      }
      targetDay.isCupMatchDay = true;
      targetDay.cupCompType = sc.compType;
      targetDay.cupRoundKey = sc.roundKey || null;
      targetDay.cupLeg = sc.cupLeg || null;
      targetDay.euroMd = sc.euroMd || null;
      targetDay.euroCompKeys = Array.isArray(sc.euroCompKeys) ? sc.euroCompKeys.slice() : null;
      targetDay.cupLabel = sc.label;
      targetDay.cupCode = sc.code;
      targetDay.eventType = 'match';
    });

    // 別フォーマットの欧州リーグフェーズ（ECS 6節 / ECT・EPC 8節）の裏進行スロットを注入
    if (Array.isArray(plannedBgEuroLeagueSlots) && plannedBgEuroLeagueSlots.length > 0) {
      plannedBgEuroLeagueSlots.forEach(bg => {
        const targetDay = gameState.calendar[bg.dayIndex];
        if (!targetDay) return;
        if (!Array.isArray(targetDay.backgroundEuroSlots)) targetDay.backgroundEuroSlots = [];
        targetDay.backgroundEuroSlots.push({
          cupCompType: bg.compType || 'euroLeaguePhase',
          cupRoundKey: bg.roundKey || null,
          cupLeg: bg.cupLeg || null,
          euroMd: bg.euroMd || null,
          euroCompKeys: Array.isArray(bg.euroCompKeys) ? bg.euroCompKeys.slice() : null
        });
      });
    }

    // 国内カップ戦早期ラウンド（R1: D3+D4, R2: +D2, R3: 3回戦）の注入
    const hasSeededDomesticCups = Boolean(
      gameState.competitions && (
        (gameState.competitions.leagueCup && gameState.competitions.leagueCup.rounds && Array.isArray(gameState.competitions.leagueCup.rounds.R1)) ||
        (gameState.competitions.nationalCup && gameState.competitions.nationalCup.rounds && (
          Array.isArray(gameState.competitions.nationalCup.rounds.R1) ||
          Array.isArray(gameState.competitions.nationalCup.rounds.R64)
        ))
      )
    );
    if (hasSeededDomesticCups && Array.isArray(plannedEarlyCupSlots) && plannedEarlyCupSlots.length > 0) {
      plannedEarlyCupSlots.forEach(sc => {
        const targetDay = gameState.calendar[sc.dayIndex];
        if (!targetDay) return;
        const canPlaceAsPlayerCupDay = Boolean(sc.playerParticipates)
          && !targetDay.isMatchDay
          && !targetDay.isIntlBreak
          && !targetDay.summerTournamentBlocked
          && (!targetDay.isCupMatchDay || (!playerHasEuro && isEuroCompType(targetDay.cupCompType)));

        if (canPlaceAsPlayerCupDay) {
          const playerGapOk = !gameState.calendar.some(other => {
            if (!other || other.dayIndex === targetDay.dayIndex) return false;
            const otherIsPlayerMatch = other.isMatchDay || (other.isCupMatchDay && (!isEuroCompType(other.cupCompType) || playerHasEuro));
            return otherIsPlayerMatch && Math.abs(other.dayIndex - targetDay.dayIndex) < 3;
          });
          if (playerGapOk) {
            // プレイヤー不参加の欧州戦日が同じ日に入っていれば、国内カップで上書きする直前に裏イベントへ退避
            if (targetDay.isCupMatchDay) {
              if (!Array.isArray(targetDay.backgroundEuroSlots)) targetDay.backgroundEuroSlots = [];
              targetDay.backgroundEuroSlots.push({
                cupCompType: targetDay.cupCompType,
                cupRoundKey: targetDay.cupRoundKey || null,
                cupLeg: targetDay.cupLeg || null,
                euroMd: targetDay.euroMd || null,
                euroCompKeys: Array.isArray(targetDay.euroCompKeys) ? targetDay.euroCompKeys.slice() : null
              });
            }
            targetDay.isCupMatchDay = true;
            targetDay.cupCompType = sc.compType;
            targetDay.cupRoundKey = sc.roundKey;
            targetDay.cupLeg = null;
            targetDay.euroMd = null;
            targetDay.cupLabel = sc.label;
            targetDay.cupCode = sc.code;
            targetDay.eventType = 'match';
            return;
          }
        }

        // 不参加または過密時は裏消化用キューに登録
        if (!Array.isArray(targetDay.backgroundCupDraws)) {
          targetDay.backgroundCupDraws = [];
        }
        targetDay.backgroundCupDraws.push({
          compType: sc.compType,
          roundKey: sc.roundKey,
          label: sc.label,
          code: sc.code
        });
      });
    }

    // 3部・4部限定カップ戦（EFT）スロットの注入
    const hasEftCup = Boolean(gameState.competitions && gameState.competitions.leagueTrophy && gameState.competitions.leagueTrophy.rounds);
    if (hasEftCup && Array.isArray(plannedEftSlots) && plannedEftSlots.length > 0) {
      plannedEftSlots.forEach(sc => {
        const targetDay = gameState.calendar[sc.dayIndex];
        if (!targetDay) return;
        const canPlaceAsPlayerEft = Boolean(sc.playerParticipates)
          && !targetDay.isMatchDay
          && !targetDay.isIntlBreak
          && !targetDay.summerTournamentBlocked
          && (!targetDay.isCupMatchDay || (!playerHasEuro && isEuroCompType(targetDay.cupCompType)));
        if (canPlaceAsPlayerEft) {
          const playerGapOk = !gameState.calendar.some(other => {
            if (!other || other.dayIndex === targetDay.dayIndex) return false;
            const otherIsPlayerMatch = other.isMatchDay || (other.isCupMatchDay && (!isEuroCompType(other.cupCompType) || playerHasEuro));
            return otherIsPlayerMatch && Math.abs(other.dayIndex - targetDay.dayIndex) < 3;
          });
          if (playerGapOk) {
            if (targetDay.isCupMatchDay) {
              if (!Array.isArray(targetDay.backgroundEuroSlots)) targetDay.backgroundEuroSlots = [];
              targetDay.backgroundEuroSlots.push({
                cupCompType: targetDay.cupCompType,
                cupRoundKey: targetDay.cupRoundKey || null,
                cupLeg: targetDay.cupLeg || null,
                euroMd: targetDay.euroMd || null,
                euroCompKeys: Array.isArray(targetDay.euroCompKeys) ? targetDay.euroCompKeys.slice() : null
              });
            }
            targetDay.isCupMatchDay = true;
            targetDay.cupCompType = 'leagueTrophy';
            targetDay.cupRoundKey = sc.roundKey;
            targetDay.cupLeg = null;
            targetDay.euroMd = null;
            targetDay.cupLabel = sc.label;
            targetDay.cupCode = 'EFT';
            targetDay.eventType = 'match';
            return;
          }
        }
        if (!Array.isArray(targetDay.backgroundCupDraws)) {
          targetDay.backgroundCupDraws = [];
        }
        targetDay.backgroundCupDraws.push({
          compType: 'leagueTrophy',
          roundKey: sc.roundKey,
          label: sc.label,
          code: 'EFT'
        });
      });
    }
    return;
  }

  // フォールバック（calendar-rules.js 未読込時または旧形式カレンダー保護用）
  const preseasonScheduleList = [
    { month: 7, minDay: 15, maxDay: 21, round: 1, label: 'WCT 第1戦', code: 'WCT' },
    { month: 7, minDay: 22, maxDay: 28, round: 2, label: 'WCT 第2戦', code: 'WCT' },
    { month: 8, minDay: 1, maxDay: 7, round: 3, label: 'WCT 決勝戦', code: 'WCT' }
  ];
  preseasonScheduleList.forEach(sc => {
    const targetDay = gameState.calendar.find(d =>
      d.month === sc.month && d.day >= sc.minDay && d.day <= sc.maxDay &&
      !d.isMatchDay && !d.isCupMatchDay && !d.isIntlBreak
    );
    if (targetDay) {
      targetDay.isCupMatchDay = true;
      targetDay.cupCompType = 'preseasonCup';
      targetDay.preseasonRound = sc.round;
      targetDay.cupLabel = sc.label;
      targetDay.cupCode = sc.code;
      targetDay.eventType = 'match';
    }
  });

  const euroScheduleList = [
    { month: 9, minDay: 15, maxDay: 22, preferredDays: [2], compType: 'euroLeaguePhase', md: 1, label: `${playerEuroCode} MD1`, code: playerEuroCode },
    { month: 10, minDay: 1, maxDay: 10, preferredDays: [2], compType: 'euroLeaguePhase', md: 2, label: `${playerEuroCode} MD2`, code: playerEuroCode },
    { month: 10, minDay: 18, maxDay: 25, preferredDays: [2, 4], compType: 'euroLeaguePhase', md: 3, label: `${playerEuroCode} MD3`, code: playerEuroCode },
    { month: 11, minDay: 3, maxDay: 12, preferredDays: [2], compType: 'euroLeaguePhase', md: 4, label: `${playerEuroCode} MD4`, code: playerEuroCode },
    { month: 11, minDay: 22, maxDay: 29, preferredDays: [2, 4], compType: 'euroLeaguePhase', md: 5, label: `${playerEuroCode} MD5`, code: playerEuroCode },
    { month: 12, minDay: 7, maxDay: 15, preferredDays: [2], compType: 'euroLeaguePhase', md: 6, label: `${playerEuroCode} MD6`, code: playerEuroCode },
    { month: 1, minDay: 18, maxDay: 24, preferredDays: [2], compType: 'euroLeaguePhase', md: 7, label: `${playerEuroCode} MD7`, code: playerEuroCode },
    { month: 1, minDay: 25, maxDay: 31, preferredDays: [2, 4], compType: 'euroLeaguePhase', md: 8, label: `${playerEuroCode} MD8`, code: playerEuroCode },
    { month: 2, minDay: 9, maxDay: 15, preferredDays: [2, 4], compType: 'euroPlayoff', cupLeg: 1, label: `${playerEuroCode} PO 第1戦`, code: playerEuroCode },
    { month: 2, minDay: 16, maxDay: 23, preferredDays: [2, 4], compType: 'euroPlayoff', cupLeg: 2, label: `${playerEuroCode} PO 第2戦`, code: playerEuroCode },
    { month: 3, minDay: 1, maxDay: 8, preferredDays: [2, 4], compType: playerEuroCompKey, roundKey: 'R16', cupLeg: 1, label: `${playerEuroCode} 決勝T 1回戦 第1戦`, code: playerEuroCode },
    { month: 3, minDay: 9, maxDay: 16, preferredDays: [2, 4], compType: playerEuroCompKey, roundKey: 'R16', cupLeg: 2, label: `${playerEuroCode} 決勝T 1回戦 第2戦`, code: playerEuroCode },
    { month: 4, minDay: 4, maxDay: 12, preferredDays: [2, 4], compType: playerEuroCompKey, roundKey: 'QF', cupLeg: 1, label: `${playerEuroCode} 準々決勝 第1戦`, code: playerEuroCode },
    { month: 4, minDay: 13, maxDay: 21, preferredDays: [2, 4], compType: playerEuroCompKey, roundKey: 'QF', cupLeg: 2, label: `${playerEuroCode} 準々決勝 第2戦`, code: playerEuroCode },
    { month: 4, minDay: 26, maxDay: 30, preferredDays: [2, 3, 4], compType: playerEuroCompKey, roundKey: 'SF', cupLeg: 1, label: `${playerEuroCode} 準決勝 第1戦`, code: playerEuroCode },
    { month: 5, minDay: 3, maxDay: 10, preferredDays: [2, 3, 4], compType: playerEuroCompKey, roundKey: 'SF', cupLeg: 2, label: `${playerEuroCode} 準決勝 第2戦`, code: playerEuroCode },
    { month: 5, minDay: 24, maxDay: 31, preferredDays: [2, 3, 6], compType: playerEuroCompKey, roundKey: 'FINAL', label: `${playerEuroCode} 決勝`, code: playerEuroCode }
  ];
  let lastEuroDayIdx = -1;
  euroScheduleList.forEach(sc => {
    const targetDay = gameState.calendar.find(d =>
      d.dayIndex > lastEuroDayIdx && d.month === sc.month && d.day >= sc.minDay && d.day <= sc.maxDay &&
      sc.preferredDays.includes(d.dayOfWeek) && !d.isMatchDay && !d.isCupMatchDay && !d.isIntlBreak
    );
    if (targetDay) {
      targetDay.isCupMatchDay = true;
      targetDay.cupCompType = sc.compType;
      targetDay.cupRoundKey = sc.roundKey || null;
      targetDay.cupLeg = sc.cupLeg || null;
      targetDay.euroMd = sc.md || null;
      targetDay.cupLabel = sc.label;
      targetDay.cupCode = sc.code;
      targetDay.eventType = 'match';
      lastEuroDayIdx = targetDay.dayIndex;
    }
  });

  const getCalendarWeekIndex = (dayIndex) => Math.floor((dayIndex + 2) / 7);
  const isCupSlotValid = (d, minAfterDayIdx = -1) => {
    if (!d || d.isMatchDay || d.isCupMatchDay || d.isIntlBreak) return false;
    if (d.dayIndex <= minAfterDayIdx || d.dayIndex < 45 || d.dayIndex >= 340) return false;
    if (d.dayOfWeek !== 2 && d.dayOfWeek !== 3) return false;
    for (const other of gameState.calendar) {
      if ((other.isMatchDay || other.isCupMatchDay) && Math.abs(d.dayIndex - other.dayIndex) < 3) return false;
    }
    const targetWeek = getCalendarWeekIndex(d.dayIndex);
    for (const other of gameState.calendar) {
      if ((other.isMatchDay || other.isCupMatchDay) && [2, 3, 4].includes(other.dayOfWeek)) {
        if (getCalendarWeekIndex(other.dayIndex) === targetWeek) return false;
      }
    }
    return true;
  };
  const domesticCupScheduleList = [
    { month: 9, minDay: 22, maxDay: 30, preferredDays: [3], compType: 'leagueCup', roundKey: 'R32', label: 'L-CUP 4回戦', code: 'L-CUP' },
    { month: 10, minDay: 25, maxDay: 31, preferredDays: [3], compType: 'leagueCup', roundKey: 'R16', label: 'L-CUP 5回戦', code: 'L-CUP' },
    { month: 12, minDay: 16, maxDay: 24, preferredDays: [3], compType: 'leagueCup', roundKey: 'QF', label: 'L-CUP 準々決勝', code: 'L-CUP' },
    { month: 1, minDay: 6, maxDay: 15, preferredDays: [2, 3], compType: 'leagueCup', roundKey: 'SF', cupLeg: 1, label: 'L-CUP 準決勝 第1戦', code: 'L-CUP' },
    { month: 2, minDay: 1, maxDay: 10, preferredDays: [2, 3], compType: 'leagueCup', roundKey: 'SF', cupLeg: 2, label: 'L-CUP 準決勝 第2戦', code: 'L-CUP' },
    { month: 2, minDay: 22, maxDay: 28, preferredDays: [0, 6, 2, 3], compType: 'leagueCup', roundKey: 'FINAL', label: 'L-CUP 決勝', code: 'L-CUP' },
    { month: 1, minDay: 5, maxDay: 12, preferredDays: [6, 3], compType: 'nationalCup', roundKey: 'R32', label: 'E-CUP 4回戦', code: 'E-CUP' },
    { month: 2, minDay: 3, maxDay: 12, preferredDays: [6, 3], compType: 'nationalCup', roundKey: 'R16', label: 'E-CUP 5回戦', code: 'E-CUP' },
    { month: 3, minDay: 1, maxDay: 22, preferredDays: [6, 3], compType: 'nationalCup', roundKey: 'QF', label: 'E-CUP 準々決勝', code: 'E-CUP' },
    { month: 4, minDay: 10, maxDay: 25, preferredDays: [6, 2, 3], compType: 'nationalCup', roundKey: 'SF', label: 'E-CUP 準決勝', code: 'E-CUP' },
    { month: 5, minDay: 12, maxDay: 20, preferredDays: [6, 3], compType: 'nationalCup', roundKey: 'FINAL', label: 'E-CUP 決勝', code: 'E-CUP' }
  ];
  const lastDomesticDayByComp = { leagueCup: -1, nationalCup: -1 };
  domesticCupScheduleList.forEach(sc => {
    const minAfter = lastDomesticDayByComp[sc.compType] ?? -1;
    let targetDay = gameState.calendar.find(d =>
      d.month === sc.month && d.day >= sc.minDay && d.day <= sc.maxDay &&
      sc.preferredDays.includes(d.dayOfWeek) && isCupSlotValid(d, minAfter)
    );
    if (!targetDay) {
      const baseDay = gameState.calendar.find(d => d.month === sc.month && d.day >= sc.minDay && d.day <= sc.maxDay) || gameState.calendar[120];
      const baseIdx = baseDay ? baseDay.dayIndex : 120;
      const candidates = gameState.calendar.filter(d => isCupSlotValid(d, minAfter)).map(d => ({ day: d, dist: Math.abs(d.dayIndex - baseIdx) })).sort((a, b) => a.dist - b.dist);
      if (candidates.length > 0) targetDay = candidates[0].day;
    }
    if (targetDay) {
      targetDay.isCupMatchDay = true;
      targetDay.cupCompType = sc.compType;
      targetDay.cupRoundKey = sc.roundKey || null;
      targetDay.cupLeg = sc.cupLeg || null;
      targetDay.euroMd = null;
      targetDay.cupLabel = sc.label;
      targetDay.cupCode = sc.code;
      targetDay.eventType = 'match';
      lastDomesticDayByComp[sc.compType] = targetDay.dayIndex;
    }
  });
}

// ==========================================
// 5. 欧州リーグフェーズ＆プレーオフの進行
// ==========================================
function advanceEuroLeaguePhase(md, targetEuroKeys = null) {
  const euroKeys = (Array.isArray(targetEuroKeys) && targetEuroKeys.length > 0)
    ? targetEuroKeys
    : ['championsCup', 'europaCup', 'conferenceCup'];
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  let playerMatch = null;
  let playerComp = null;

  euroKeys.forEach(ek => {
    const comp = gameState.competitions && gameState.competitions[ek];
    if (!comp || !comp.leagueSchedule) return;

    const roundMatches = comp.leagueSchedule[md - 1];
    if (!roundMatches) return;

    comp.currentMatchweek = Math.max(comp.currentMatchweek || 0, md);

    roundMatches.forEach(m => {
      if (m.played) return;

      const isHomePlayer = (playerClub && m.homeId === playerClub.id);
      const isAwayPlayer = (playerClub && m.awayId === playerClub.id);

      if (isHomePlayer || isAwayPlayer) {
        playerMatch = m;
        playerComp = comp;
      } else {
        const res = simQuickMatch(m.homeClub, m.awayClub, ek, false, { roundKey: 'LP', euroMd: md });
        m.homeScore = res.homeScore;
        m.awayScore = res.awayScore;
        m.played = true;

        const h = comp.participants.find(c => c.id === m.homeId);
        const a = comp.participants.find(c => c.id === m.awayId);
        if (h && a) {
          h.played++;
          a.played++;
          h.gf += res.homeScore;
          h.ga += res.awayScore;
          a.gf += res.awayScore;
          a.ga += res.homeScore;
          h.gd = h.gf - h.ga;
          a.gd = a.gf - a.ga;

          if (res.homeScore > res.awayScore) {
            h.won++;
            h.pts += 3;
            a.lost++;
          } else if (res.homeScore < res.awayScore) {
            a.won++;
            a.pts += 3;
            h.lost++;
          } else {
            h.drawn++;
            a.drawn++;
            h.pts += 1;
            a.pts += 1;
          }
        }

        let euroQuickRes = null;
        if (typeof simulateAndRecordQuickMatchPlayerStats === 'function') {
          euroQuickRes = simulateAndRecordQuickMatchPlayerStats(ek, m.homeClub, m.awayClub, res.homeScore, res.awayScore, {
            recordOfficial: true,
            week: md,
            homePossession: res.homePossession,
            simResult: res._simResult || null
          });
        }
        if (typeof recordMatchTeamStatsForClubs === 'function') {
          const euroMdPayload = {
            week: md,
            compKey: ek,
            homeScore: res.homeScore,
            awayScore: res.awayScore,
            ...((euroQuickRes && euroQuickRes.dStats) || {}),
            homeScorers: (euroQuickRes && euroQuickRes.homeScorers) || [],
            awayScorers: (euroQuickRes && euroQuickRes.awayScorers) || [],
            yellowCardEvents: (euroQuickRes && euroQuickRes.yellowCardEvents) || [],
            redCardEvents: (euroQuickRes && euroQuickRes.redCardEvents) || [],
            _simResult: res._simResult || null
          };
          recordMatchTeamStatsForClubs(ek, m.homeClub, m.awayClub, euroMdPayload);
          if (typeof applyDetailedMatchTeamStats === 'function' && typeof buildDetailedMatchTeamStats === 'function') {
            applyDetailedMatchTeamStats(m, buildDetailedMatchTeamStats({ homeClub: m.homeClub, awayClub: m.awayClub, existing: euroMdPayload }));
          }
        }
      }
    });

    // 最終節（ECT/EPCは第8節、ECSは第6節）の全試合消化完了時：1〜8位がR16進出、9〜24位がプレーオフ進出
    const totalMds = Array.isArray(comp.leagueSchedule) && comp.leagueSchedule.length > 0
      ? comp.leagueSchedule.length
      : (comp.leagueMatchCount || (comp.shortCode === 'ECS' ? 6 : 8));
    if (md >= totalMds && roundMatches.every(m => m.played)) {
      finalizeEuroLeaguePhaseToKnockout(comp);
    }
  });

  return { playerMatch, playerComp };
}

function resolveRegionalCupClubById(cid) {
  if (!cid || typeof cid !== 'string') return null;
  const m = cid.match(/^(es|it|de|fr)_reg_(\d+)$/i);
  if (!m) return null;
  const pfxMap = { es: 'ESP', it: 'ITA', de: 'GER', fr: 'FRA' };
  const cc = pfxMap[m[1].toLowerCase()];
  const num = parseInt(m[2], 10);
  if (!cc || !num || num < 1) return null;
  const list = buildRegionalCupClubs(cc, Math.max(28, num));
  return list[num - 1] || null;
}

function resolveCanonicalClubForKnockout(c, fallbackId = null) {
  const cid = (c && c.id) || fallbackId;
  if (cid && typeof getClubById === 'function') {
    const canonical = getClubById(cid);
    if (canonical && Array.isArray(canonical.players) && canonical.players.length > 0) {
      return canonical;
    }
  }
  if (!c && cid) {
    const regClub = resolveRegionalCupClubById(cid);
    if (regClub) return regClub;
  }
  return c;
}

// 8節終了時：1〜8位ストレート進出、9〜24位シード順プレーオフ（9-16位 vs 17-24位）生成
function finalizeEuroLeaguePhaseToKnockout(comp) {
  if (!comp || comp.phase !== 'LEAGUE') return;
  comp.phase = 'PLAYOFF';

  const sorted = [...comp.participants].sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.gd || 0) - (a.gd || 0) || (b.gf || 0) - (a.gf || 0));
  const top8 = sorted.slice(0, 8).map(resolveCanonicalClubForKnockout);
  const playoffClubs = sorted.slice(8, 24).map(resolveCanonicalClubForKnockout); // 9〜24位（計16チーム）

  comp.top8Direct = top8;
  const poMatches = [];
  if (playoffClubs.length === 16) {
    // 9-10 vs 23-24, 11-12 vs 21-22, 13-14 vs 19-20, 15-16 vs 17-18 のシードペア抽選（下位シードが1stホーム、上位シードが2ndホームの2レグ制）
    for (let g = 0; g < 8; g += 2) {
      const oppA = 15 - g;
      const oppB = 14 - g;
      const swap = Math.random() < 0.5;
      poMatches.push(createKnockoutPairMatch(playoffClubs[swap ? oppB : oppA], playoffClubs[g], true));
      poMatches.push(createKnockoutPairMatch(playoffClubs[swap ? oppA : oppB], playoffClubs[g + 1], true));
    }
  } else {
    const half = Math.floor(playoffClubs.length / 2);
    for (let i = 0; i < half; i++) {
      const awayIdx = playoffClubs.length - 1 - i;
      if (playoffClubs[i] && playoffClubs[awayIdx]) {
        poMatches.push(createKnockoutPairMatch(playoffClubs[awayIdx], playoffClubs[i], true));
      }
    }
  }
  comp.playoffs = poMatches;
}

function finalizeEuroPlayoffToR16(comp) {
  if (!comp || !Array.isArray(comp.playoffs) || comp.playoffs.length === 0) return;
  if (comp.phase === 'KNOCKOUT' && comp.rounds && comp.rounds.R16 && comp.rounds.R16.length > 0) return;
  if (!comp.playoffs.every(m => m.played)) return;

  const poWinners = comp.playoffs
    .map(m => resolveCanonicalClubForKnockout(m.winnerClub || (m.winnerId === m.homeId ? m.homeClub : m.awayClub)))
    .filter(Boolean);
  if (poWinners.length >= 8 && comp.top8Direct) {
    comp.phase = 'KNOCKOUT';
    const top8Resolved = comp.top8Direct.map(resolveCanonicalClubForKnockout);
    const r16Matches = [];
    if (top8Resolved.length === 8 && poWinners.length === 8) {
      // 左右対称固定ツリー配置（1位と2位・3位と4位が決勝まで当たらない別山へ配置。PO勝者が1stホーム、Top8が2ndホーム）
      const s0 = Math.random() < 0.5 ? 1 : 0;
      const s1 = Math.random() < 0.5 ? 1 : 0;
      const s2 = Math.random() < 0.5 ? 1 : 0;
      const s3 = Math.random() < 0.5 ? 1 : 0;
      // 左山 (R16[0..3]): 1位, 8位, 4位, 5位
      r16Matches.push(createKnockoutPairMatch(poWinners[6 + s0], top8Resolved[0], true));
      r16Matches.push(createKnockoutPairMatch(poWinners[0 + s1], top8Resolved[7], true));
      r16Matches.push(createKnockoutPairMatch(poWinners[4 + s2], top8Resolved[3], true));
      r16Matches.push(createKnockoutPairMatch(poWinners[2 + s3], top8Resolved[4], true));
      // 右山 (R16[4..7]): 2位, 7位, 3位, 6位
      r16Matches.push(createKnockoutPairMatch(poWinners[6 + (1 - s0)], top8Resolved[1], true));
      r16Matches.push(createKnockoutPairMatch(poWinners[0 + (1 - s1)], top8Resolved[6], true));
      r16Matches.push(createKnockoutPairMatch(poWinners[4 + (1 - s2)], top8Resolved[2], true));
      r16Matches.push(createKnockoutPairMatch(poWinners[2 + (1 - s3)], top8Resolved[5], true));
    } else {
      const count = Math.min(top8Resolved.length, poWinners.length);
      for (let i = 0; i < count; i++) {
        r16Matches.push(createKnockoutPairMatch(poWinners[count - 1 - i], top8Resolved[i], true));
      }
    }
    comp.rounds.R16 = r16Matches;
  }
}

function resolveCompKeyFromObj(comp) {
  if (!comp) return '';
  const sc = comp.shortCode;
  if (sc === 'L-CUP') return 'leagueCup';
  if (['E-CUP', 'N-CUP', 'S-CUP', 'I-CUP', 'G-CUP', 'F-CUP'].includes(sc)) return 'nationalCup';
  if (sc === 'EFT') return 'leagueTrophy';
  if (sc === 'ECT') return 'championsCup';
  if (sc === 'EPC') return 'europaCup';
  if (sc === 'ECS') return 'conferenceCup';
  return '';
}

function simulateCupAiPairLeg(m, compType, roundKey, legNumber) {
  if (!m) return;
  const hClub = resolveCanonicalClubForKnockout(m.homeClub);
  const aClub = resolveCanonicalClubForKnockout(m.awayClub);
  if (hClub) m.homeClub = hClub;
  if (aClub) m.awayClub = aClub;

  if (m.isTwoLeg) {
    if (!m.leg1) m.leg1 = { played: false, homeId: m.homeId, awayId: m.awayId, homeScore: null, awayScore: null };
    if (!m.leg2) m.leg2 = { played: false, homeId: m.awayId, awayId: m.homeId, homeScore: null, awayScore: null, ftHomeScore: null, ftAwayScore: null, isExtraTime: false, pkHome: null, pkAway: null, pkHistory: [] };

    if ((legNumber === 1 || (!legNumber && !m.leg1.played)) && !m.leg1.played) {
      const res1 = simKnockoutMatch(m.homeClub, m.awayClub, compType, { roundKey, legNumber: 1 });
      m.leg1.homeScore = res1.homeScore;
      m.leg1.awayScore = res1.awayScore;
      m.leg1.ftHomeScore = res1.ftHomeScore;
      m.leg1.ftAwayScore = res1.ftAwayScore;
      m.leg1.played = true;
      m.aggHome = res1.homeScore;
      m.aggAway = res1.awayScore;
      let leg1StatRes = null;
      if (typeof simulateAndRecordQuickMatchPlayerStats === 'function') {
        leg1StatRes = simulateAndRecordQuickMatchPlayerStats(compType, m.homeClub, m.awayClub, res1.homeScore, res1.awayScore, {
          recordOfficial: true,
          week: `${roundKey}_L1`,
          homePossession: res1.homePossession,
          simResult: res1._simResult || null
        });
      }
      if (typeof recordMatchTeamStatsForClubs === 'function') {
        const leg1Payload = {
          week: `${roundKey}_L1`,
          compKey: compType,
          homeScore: res1.homeScore,
          awayScore: res1.awayScore,
          ...((leg1StatRes && leg1StatRes.dStats) || {}),
          homeScorers: (leg1StatRes && leg1StatRes.homeScorers) || [],
          awayScorers: (leg1StatRes && leg1StatRes.awayScorers) || [],
          yellowCardEvents: (leg1StatRes && leg1StatRes.yellowCardEvents) || [],
          redCardEvents: (leg1StatRes && leg1StatRes.redCardEvents) || [],
          _simResult: res1._simResult || null
        };
        recordMatchTeamStatsForClubs(compType, m.homeClub, m.awayClub, leg1Payload);
        if (typeof applyDetailedMatchTeamStats === 'function' && typeof buildDetailedMatchTeamStats === 'function') {
          applyDetailedMatchTeamStats(m.leg1, buildDetailedMatchTeamStats({ homeClub: m.homeClub, awayClub: m.awayClub, existing: leg1Payload }));
        }
      }
    }

    if (legNumber === 2 || !legNumber) {
      if (!m.leg1.played) {
        simulateCupAiPairLeg(m, compType, roundKey, 1);
      }
      if (!m.leg2.played) {
        const res2 = simKnockoutMatch(m.awayClub, m.homeClub, compType, {
          roundKey,
          legNumber: 2,
          aggHomeBefore: m.leg1.awayScore,
          aggAwayBefore: m.leg1.homeScore
        });
        m.leg2.homeScore = res2.homeScore;
        m.leg2.awayScore = res2.awayScore;
        m.leg2.ftHomeScore = res2.ftHomeScore;
        m.leg2.ftAwayScore = res2.ftAwayScore;
        m.leg2.isExtraTime = Boolean(res2.isExtraTime);
        m.leg2.pkHome = res2.pkHome;
        m.leg2.pkAway = res2.pkAway;
        m.leg2.pkHistory = Array.isArray(res2.pkHistory) ? res2.pkHistory : [];
        m.leg2.played = true;

        m.aggHome = (m.leg1.homeScore || 0) + res2.awayScore;
        m.aggAway = (m.leg1.awayScore || 0) + res2.homeScore;
        m.homeScore = m.aggHome;
        m.awayScore = m.aggAway;
        m.ftHomeScore = (m.leg1.homeScore || 0) + res2.ftAwayScore;
        m.ftAwayScore = (m.leg1.awayScore || 0) + res2.ftHomeScore;
        m.isExtraTime = Boolean(res2.isExtraTime);
        m.pkHome = res2.pkAway != null ? res2.pkAway : null;
        m.pkAway = res2.pkHome != null ? res2.pkHome : null;
        m.pkHistory = m.leg2.pkHistory;
        m.winnerId = res2.winnerId;
        m.winnerClub = res2.winnerClub;
        m.played = true;
        let leg2StatRes = null;
        if (typeof simulateAndRecordQuickMatchPlayerStats === 'function') {
          leg2StatRes = simulateAndRecordQuickMatchPlayerStats(compType, m.awayClub, m.homeClub, res2.homeScore, res2.awayScore, {
            recordOfficial: true,
            week: `${roundKey}_L2`,
            homePossession: res2.homePossession,
            simResult: res2._simResult || null
          });
        }
        if (typeof recordMatchTeamStatsForClubs === 'function') {
          const leg2Payload = {
            week: `${roundKey}_L2`,
            compKey: compType,
            homeScore: res2.homeScore,
            awayScore: res2.awayScore,
            ...((leg2StatRes && leg2StatRes.dStats) || {}),
            homeScorers: (leg2StatRes && leg2StatRes.homeScorers) || [],
            awayScorers: (leg2StatRes && leg2StatRes.awayScorers) || [],
            yellowCardEvents: (leg2StatRes && leg2StatRes.yellowCardEvents) || [],
            redCardEvents: (leg2StatRes && leg2StatRes.redCardEvents) || [],
            _simResult: res2._simResult || null
          };
          recordMatchTeamStatsForClubs(compType, m.awayClub, m.homeClub, leg2Payload);
          if (typeof applyDetailedMatchTeamStats === 'function' && typeof buildDetailedMatchTeamStats === 'function') {
            applyDetailedMatchTeamStats(m.leg2, buildDetailedMatchTeamStats({ homeClub: m.awayClub, awayClub: m.homeClub, existing: leg2Payload }));
          }
        }
      }
    }
    return;
  }

  // 一発勝負
  if (!m.played) {
    const res = simKnockoutMatch(m.homeClub, m.awayClub, compType, { roundKey });
    m.homeScore = res.homeScore;
    m.awayScore = res.awayScore;
    m.ftHomeScore = res.ftHomeScore;
    m.ftAwayScore = res.ftAwayScore;
    m.isExtraTime = Boolean(res.isExtraTime);
    m.pkHome = res.pkHome;
    m.pkAway = res.pkAway;
    m.pkHistory = Array.isArray(res.pkHistory) ? res.pkHistory : [];
    m.winnerId = res.winnerId;
    m.winnerClub = res.winnerClub;
    m.played = true;
    let koStatRes = null;
    if (typeof simulateAndRecordQuickMatchPlayerStats === 'function') {
      koStatRes = simulateAndRecordQuickMatchPlayerStats(compType, m.homeClub, m.awayClub, res.homeScore, res.awayScore, {
        recordOfficial: true,
        week: roundKey,
        homePossession: res.homePossession,
        simResult: res._simResult || null
      });
    }
    if (typeof recordMatchTeamStatsForClubs === 'function') {
      const koPayload = {
        week: roundKey,
        compKey: compType,
        homeScore: res.homeScore,
        awayScore: res.awayScore,
        ...((koStatRes && koStatRes.dStats) || {}),
        homeScorers: (koStatRes && koStatRes.homeScorers) || [],
        awayScorers: (koStatRes && koStatRes.awayScorers) || [],
        yellowCardEvents: (koStatRes && koStatRes.yellowCardEvents) || [],
        redCardEvents: (koStatRes && koStatRes.redCardEvents) || [],
        _simResult: res._simResult || null
      };
      recordMatchTeamStatsForClubs(compType, m.homeClub, m.awayClub, koPayload);
      if (typeof applyDetailedMatchTeamStats === 'function' && typeof buildDetailedMatchTeamStats === 'function') {
        applyDetailedMatchTeamStats(m, buildDetailedMatchTeamStats({ homeClub: m.homeClub, awayClub: m.awayClub, existing: koPayload }));
      }
    }
  }
}

// プレーオフ（9〜24位）の進行
function advanceEuroPlayoffRound(legNumber = null) {
  const euroKeys = ['championsCup', 'europaCup', 'conferenceCup'];
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  let playerMatch = null;
  let playerComp = null;

  euroKeys.forEach(ek => {
    const comp = gameState.competitions && gameState.competitions[ek];
    if (!comp || !comp.playoffs) return;

    comp.playoffs.forEach(m => {
      if (m.played) return;
      const isHomePlayer = (playerClub && m.homeId === playerClub.id);
      const isAwayPlayer = (playerClub && m.awayId === playerClub.id);

      if (isHomePlayer || isAwayPlayer) {
        const legDone = m.isTwoLeg
          ? (legNumber === 1 ? Boolean(m.leg1 && m.leg1.played) : (legNumber === 2 ? Boolean(m.leg2 && m.leg2.played) : Boolean(m.played)))
          : Boolean(m.played);
        if (!legDone) {
          playerMatch = m;
          playerComp = comp;
        }
      } else {
        simulateCupAiPairLeg(m, ek, 'PO', legNumber);
      }
    });

    finalizeEuroPlayoffToR16(comp);
  });

  return { playerMatch, playerComp };
}

const ROUND_NEXT_KEYS = {
  R64: 'R32',
  R1: 'R2',
  R2: 'R3',
  R3: 'R32',
  R32: 'R16',
  R16: 'QF',
  QF: 'SF',
  SF: 'FINAL'
};

function advanceCupBracketIfRoundComplete(comp, roundKey) {
  if (!comp || !comp.rounds || !Array.isArray(comp.rounds[roundKey])) return;
  const matches = comp.rounds[roundKey];
  if (matches.length === 0 || !matches.every(m => m.played)) return;

  const winners = matches.map(m => {
    const rawWin = m.winnerClub || (m.winnerId === m.homeId ? m.homeClub : m.awayClub);
    return resolveCanonicalClubForKnockout(rawWin, m.winnerId || m.homeId || m.awayId);
  }).filter(Boolean);
  const nextKey = (comp.shortCode === 'EFT' && roundKey === 'R1') ? 'R32' : ROUND_NEXT_KEYS[roundKey];
  if (nextKey) {
    if (!comp.rounds[nextKey] || comp.rounds[nextKey].length === 0) {
      let nextParticipants = [...winners];
      const isDomesticCup = (comp.shortCode === 'L-CUP' || comp.shortCode === 'E-CUP' || comp.shortCode === 'N-CUP');
      if (comp.shortCode === 'EFT' && roundKey === 'R1' && nextKey === 'R32') {
        const d3Clubs = (gameState.competitions && gameState.competitions.leagueOne && Array.isArray(gameState.competitions.leagueOne.clubs))
          ? gameState.competitions.leagueOne.clubs
          : [];
        const seedIds = Array.isArray(comp.seedClubIds) ? comp.seedClubIds : d3Clubs.slice(0, 16).map(c => c.id);
        const usedIds = new Set(nextParticipants.map(c => c.id));
        seedIds.forEach(sid => {
          const found = d3Clubs.find(c => c && c.id === sid);
          if (found && !usedIds.has(found.id)) {
            usedIds.add(found.id);
            nextParticipants.push(found);
          }
        });
      } else if (isDomesticCup && roundKey === 'R1' && nextKey === 'R2') {
        const d2Clubs = (gameState.competitions && gameState.competitions.championship && Array.isArray(gameState.competitions.championship.clubs))
          ? gameState.competitions.championship.clubs
          : [];
        const usedIds = new Set(nextParticipants.map(c => c.id));
        d2Clubs.forEach(c => { if (c && !usedIds.has(c.id)) { usedIds.add(c.id); nextParticipants.push(c); } });
      } else if (isDomesticCup && roundKey === 'R3' && nextKey === 'R32') {
        const d1Clubs = Array.isArray(gameState.clubs) ? gameState.clubs : [];
        const usedIds = new Set(nextParticipants.map(c => c.id));
        d1Clubs.forEach(c => { if (c && !usedIds.has(c.id)) { usedIds.add(c.id); nextParticipants.push(c); } });
      }
      const compTypeKey = resolveCompKeyFromObj(comp);
      const nextIsTwoLeg = isTwoLegRound(compTypeKey, nextKey);
      comp.rounds[nextKey] = generateKnockoutRound(nextParticipants, isFixedBracketCompetition(comp), nextIsTwoLeg);
      comp.currentRoundKey = nextKey;
    }
  } else if (roundKey === 'FINAL' && winners[0]) {
    comp.winner = winners[0];
  }
}

// 国内カップ戦・欧州決勝Tの進行
function processCupMatchDay(compType, roundKey, skipSiblingEuro = false, legNumber = null) {
  const euroKeys = ['championsCup', 'europaCup', 'conferenceCup'];
  if (!skipSiblingEuro && euroKeys.includes(compType)) {
    euroKeys.forEach(otherKey => {
      if (otherKey !== compType) {
        processCupMatchDay(otherKey, roundKey, true, legNumber);
      }
    });
  }

  const comp = gameState.competitions && gameState.competitions[compType];
  if (!comp || !comp.rounds || !comp.rounds[roundKey]) return null;

  const matches = comp.rounds[roundKey];
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  const pId = playerClub ? playerClub.id : null;

  let playerMatch = null;
  const winners = [];

  matches.forEach(m => {
    if (m.played) {
      if (m.winnerClub) winners.push(m.winnerClub);
      return;
    }

    const isHomePlayer = Boolean(pId && m.homeId === pId);
    const isAwayPlayer = Boolean(pId && m.awayId === pId);

    if (isHomePlayer || isAwayPlayer) {
      const oppClub = isHomePlayer ? resolveCanonicalClubForKnockout(m.awayClub) : resolveCanonicalClubForKnockout(m.homeClub);
      if (oppClub && oppClub.country === 'ENG' && (!Array.isArray(oppClub.players) || oppClub.players.length < 11)) {
        ensurePlayableClubStructure(oppClub);
      }
      if (isHomePlayer) m.awayClub = oppClub;
      else m.homeClub = oppClub;
      const legDone = m.isTwoLeg
        ? (legNumber === 1 ? Boolean(m.leg1 && m.leg1.played) : (legNumber === 2 ? Boolean(m.leg2 && m.leg2.played) : Boolean(m.played)))
        : Boolean(m.played);
      if (!legDone) {
        playerMatch = m;
      }
    } else {
      simulateCupAiPairLeg(m, compType, roundKey, legNumber);
      if (m.played && m.winnerClub) winners.push(m.winnerClub);
    }
  });

  if (!playerMatch) {
    advanceCupBracketIfRoundComplete(comp, roundKey);
  }

  return { comp, matches, playerMatch, winners };
}

function finalizeCupMatch(compType, roundKey, match, userWon, homeScore, awayScore, pkHome = null, pkAway = null, extraOpts = {}) {
  const comp = gameState.competitions && gameState.competitions[compType];
  if (!comp || !match) return;

  const pClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  const legNumber = extraOpts.legNumber || null;

  if (match.isTwoLeg && legNumber === 1) {
    if (!match.leg1) {
      match.leg1 = { played: false, homeId: match.homeId, awayId: match.awayId, homeScore: null, awayScore: null };
    }
    match.leg1.homeScore = homeScore;
    match.leg1.awayScore = awayScore;
    match.leg1.ftHomeScore = extraOpts.ftHomeScore != null ? extraOpts.ftHomeScore : homeScore;
    match.leg1.ftAwayScore = extraOpts.ftAwayScore != null ? extraOpts.ftAwayScore : awayScore;
    match.leg1.played = true;
    match.aggHome = homeScore;
    match.aggAway = awayScore;
    return;
  }

  if (match.isTwoLeg) {
    if (!match.leg1) {
      match.leg1 = { played: true, homeId: match.homeId, awayId: match.awayId, homeScore: 0, awayScore: 0 };
    }
    if (!match.leg2) {
      match.leg2 = { played: false, homeId: match.awayId, awayId: match.homeId, homeScore: null, awayScore: null, ftHomeScore: null, ftAwayScore: null, isExtraTime: false, pkHome: null, pkAway: null, pkHistory: [] };
    }
    // 2ndレグのホームは match.awayId
    const l2FtH = extraOpts.ftHomeScore != null ? extraOpts.ftHomeScore : homeScore;
    const l2FtA = extraOpts.ftAwayScore != null ? extraOpts.ftAwayScore : awayScore;
    match.leg2.homeScore = homeScore;
    match.leg2.awayScore = awayScore;
    match.leg2.ftHomeScore = l2FtH;
    match.leg2.ftAwayScore = l2FtA;
    match.leg2.isExtraTime = Boolean(extraOpts.isExtraTime);
    match.leg2.pkHome = pkHome;
    match.leg2.pkAway = pkAway;
    match.leg2.pkHistory = Array.isArray(extraOpts.pkHistory) ? extraOpts.pkHistory : [];
    match.leg2.played = true;

    const l1H = match.leg1.homeScore || 0;
    const l1A = match.leg1.awayScore || 0;
    match.aggHome = l1H + awayScore;
    match.aggAway = l1A + homeScore;
    match.homeScore = match.aggHome;
    match.awayScore = match.aggAway;
    match.ftHomeScore = l1H + l2FtA;
    match.ftAwayScore = l1A + l2FtH;
    match.isExtraTime = Boolean(extraOpts.isExtraTime);
    match.pkHome = pkAway != null ? pkAway : null;
    match.pkAway = pkHome != null ? pkHome : null;
    match.pkHistory = match.leg2.pkHistory;
    const isPlayerMatchHome = pClub ? (match.homeId === pClub.id) : false;
    const pairHomeWon = isPlayerMatchHome ? Boolean(userWon) : !userWon;
    match.played = true;
    match.winnerId = pairHomeWon ? match.homeId : match.awayId;
    match.winnerClub = pairHomeWon
      ? (pClub && isPlayerMatchHome ? pClub : match.homeClub)
      : (pClub && !isPlayerMatchHome ? pClub : match.awayClub);
  } else {
    const isPlayerHome = pClub ? (match.homeId === pClub.id) : true;
    const homeWon = isPlayerHome ? Boolean(userWon) : !userWon;

    match.homeScore = homeScore;
    match.awayScore = awayScore;
    match.ftHomeScore = extraOpts.ftHomeScore != null ? extraOpts.ftHomeScore : homeScore;
    match.ftAwayScore = extraOpts.ftAwayScore != null ? extraOpts.ftAwayScore : awayScore;
    match.isExtraTime = Boolean(extraOpts.isExtraTime);
    match.pkHome = pkHome;
    match.pkAway = pkAway;
    match.pkHistory = Array.isArray(extraOpts.pkHistory) ? extraOpts.pkHistory : [];
    match.played = true;
    match.winnerId = homeWon ? match.homeId : match.awayId;
    match.winnerClub = homeWon
      ? (pClub && isPlayerHome ? pClub : match.homeClub)
      : (pClub && !isPlayerHome ? pClub : match.awayClub);
  }

  advanceCupBracketIfRoundComplete(comp, roundKey);

  if (roundKey === 'FINAL') {
    comp.winner = match.winnerClub;
    if (userWon && pClub) {
      pClub.funds = (pClub.funds || 0) + (comp.prizeMoney || 0);
      if (typeof addDailyLog === 'function') {
        addDailyLog(`【祝！${comp.name} 優勝】賞金 ${typeof formatMoney === 'function' ? formatMoney(comp.prizeMoney || 0) : ('£' + ((comp.prizeMoney || 0) / 1000).toFixed(1) + 'M')} をクラブ資金に獲得しました！`);
      }
    }
  }
}

// 過密日程判定
function checkScheduleCongestion() {
  if (!gameState.calendar || gameState.currentDayIndex == null) {
    return { isCongested: false, staminaMultiplier: 1.0, injuryChanceMultiplier: 1.0 };
  }

  const curIdx = gameState.currentDayIndex;
  let matchCountNear = 0;
  for (let i = Math.max(0, curIdx - 4); i <= Math.min(gameState.calendar.length - 1, curIdx + 3); i++) {
    const d = gameState.calendar[i];
    if (!d) continue;
    if (d.isMatchDay) {
      matchCountNear++;
    } else if (d.isCupMatchDay) {
      const hasPlayerMatch = typeof getCalendarDayPlayerMatch === 'function' ? Boolean(getCalendarDayPlayerMatch(d)) : true;
      if (hasPlayerMatch) matchCountNear++;
    }
  }

  const isCongested = (matchCountNear >= 2);
  return {
    isCongested,
    staminaMultiplier: isCongested ? 1.25 : 1.0,
    injuryChanceMultiplier: isCongested ? 1.20 : 1.0
  };
}

// 下部リーグ・昇格クラブにフル機能（20名スカッド・監督・コーチ・資金・サポーター）を保証するヘルパー
function ensurePlayableClubStructure(club, divisionOverride = null) {
  if (!club) return club;
  const usedNames = new Set((club.players || []).map(p => p.name));
  const cid = String(club.id || '');
  const resolvedDiv = divisionOverride
    || (['d1', 'd2', 'd3', 'd4'].includes(club.division) ? club.division : null)
    || (cid.startsWith('l2_') ? 'd4' : (cid.startsWith('l1_') ? 'd3' : 'd2'));
  const rawTeamOvr = typeof club.basePower === 'number'
    ? club.basePower
    : (resolvedDiv === 'd4' ? 53 : (resolvedDiv === 'd3' ? 61 : 68));

  let squadGenPower;
  let maxAllowedOvr;
  if (resolvedDiv === 'd4') {
    squadGenPower = Math.max(36, Math.min(44, rawTeamOvr - 14));
    maxAllowedOvr = rawTeamOvr >= 55 ? 62 : (rawTeamOvr >= 52 ? 60 : 58);
  } else if (resolvedDiv === 'd3') {
    squadGenPower = Math.max(43, Math.min(51, rawTeamOvr - 14));
    maxAllowedOvr = rawTeamOvr >= 63 ? 69 : (rawTeamOvr >= 60 ? 67 : 65);
  } else if (resolvedDiv === 'd2') {
    const isD2DefinitionScale = cid.startsWith('c') || rawTeamOvr >= 64;
    squadGenPower = isD2DefinitionScale
      ? Math.max(50, Math.min(60, rawTeamOvr - 14))
      : Math.max(50, Math.min(60, rawTeamOvr));
    maxAllowedOvr = rawTeamOvr >= 72 ? 76 : (rawTeamOvr >= 69 ? 74 : 72);
  } else {
    squadGenPower = Math.max(60, Math.min(76, rawTeamOvr));
    maxAllowedOvr = 88;
  }

  const hasIncompletePlaceholderRoster = Array.isArray(club.players) && club.players.length > 0
    && club.players.some(p => p && (p._isMatchPlaceholder || typeof p.wage !== 'number' || typeof p.contractYears !== 'number'));
  if (!Array.isArray(club.players) || club.players.length < 11 || hasIncompletePlaceholderRoster) {
    if (typeof createSquad === 'function') {
      const rules = typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES : null;
      const homeRatio = resolvedDiv === 'd4' ? 0.88 : (resolvedDiv === 'd3' ? 0.82 : (rules ? rules.D2_HOME_RATIO : 0.75));
      const minHomeCount = resolvedDiv === 'd4' ? 15 : (resolvedDiv === 'd3' ? 14 : (rules ? rules.D2_MIN_HOME_COUNT : 12));
      club.players = createSquad(squadGenPower, usedNames, { division: resolvedDiv, homeRatio, minHomeCount });
    } else if (typeof ALL_POSITIONS !== 'undefined' && typeof createPlayer === 'function') {
      club.players = ALL_POSITIONS.map(pos => createPlayer(pos, squadGenPower, false, usedNames));
    }
    if (Array.isArray(club.players) && typeof capGeneratedPlayerOvr === 'function') {
      club.players.forEach(p => capGeneratedPlayerOvr(p, maxAllowedOvr));
    }
  }
  if (!Array.isArray(club.youthSquad) && typeof createYouthSquad === 'function') {
    club.youthSquad = createYouthSquad(usedNames, { division: resolvedDiv });
  }
  if (typeof club.funds !== 'number') {
    if (resolvedDiv === 'd4') {
      club.funds = Math.round((2000 + Math.max(0, rawTeamOvr - 50) * 350) / 100) * 100;
    } else if (resolvedDiv === 'd3') {
      club.funds = Math.round((4500 + Math.max(0, rawTeamOvr - 58) * 750) / 250) * 250;
    } else {
      club.funds = Math.round((20000 + Math.max(0, rawTeamOvr - 66) * 2800) / 500) * 500;
    }
  }
  if (typeof club.supporters !== 'number') {
    if (resolvedDiv === 'd4') {
      club.supporters = Math.round((2200 + Math.max(0, rawTeamOvr - 50) * 380) / 100) * 100;
    } else if (resolvedDiv === 'd3') {
      club.supporters = Math.round((4800 + Math.max(0, rawTeamOvr - 58) * 650) / 250) * 250;
    } else {
      club.supporters = Math.round((10500 + Math.max(0, rawTeamOvr - 66) * 1125) / 500) * 500;
    }
  }
  if (typeof club.boardConfidence !== 'number') club.boardConfidence = 75;
  if (!club.formation) club.formation = '4-3-3';
  if (!club.tactic) club.tactic = 'counter';
  if (!club.manager && typeof MANAGERS_DATABASE !== 'undefined' && Array.isArray(MANAGERS_DATABASE) && MANAGERS_DATABASE.length > 0 && typeof createManager === 'function') {
    const preferredRanks = resolvedDiv === 'd4'
      ? ['D', 'E', 'C']
      : (resolvedDiv === 'd3' ? ['C', 'D'] : (rawTeamOvr >= 72 ? ['B', 'C'] : ['C', 'D']));
    let mgrPool = MANAGERS_DATABASE.filter(m => m && preferredRanks.includes(m.rank));
    if (mgrPool.length === 0) {
      mgrPool = MANAGERS_DATABASE.filter(m => m && m.rank !== 'S' && m.rank !== 'A');
    }
    if (mgrPool.length === 0) mgrPool = MANAGERS_DATABASE;
    const idSeed = String(club.id || club.name || resolvedDiv).split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 19, 7);
    const pickedDef = mgrPool[Math.abs(idSeed) % mgrPool.length];
    const wageMult = resolvedDiv === 'd4' ? 0.25 : (resolvedDiv === 'd3' ? 0.45 : 1.0);
    const scaledMgrDef = wageMult < 1.0
      ? { ...pickedDef, weeklyWage: Math.max(6, Math.round((pickedDef.weeklyWage || 38) * wageMult)) }
      : pickedDef;
    club.manager = createManager(scaledMgrDef, club.id, usedNames);
  }
  if (!club.coaches && typeof createInitialCoaches === 'function') {
    const coaches = createInitialCoaches(Boolean(club.isPlayer));
    if (resolvedDiv === 'd4' || resolvedDiv === 'd3') {
      const cWageMult = resolvedDiv === 'd4' ? 0.22 : 0.42;
      const scaleCoach = (ch) => {
        if (!ch) return ch;
        ch.rank = resolvedDiv === 'd4' ? 'D' : 'C';
        ch.weeklyWage = Math.max(3, Math.round((ch.weeklyWage || 18) * cWageMult));
        return ch;
      };
      if (Array.isArray(coaches.attacking)) coaches.attacking.forEach(scaleCoach);
      if (Array.isArray(coaches.defending)) coaches.defending.forEach(scaleCoach);
      if (coaches.goalkeeping) scaleCoach(coaches.goalkeeping);
      if (coaches.fitness) scaleCoach(coaches.fitness);
    }
    club.coaches = coaches;
  }
  if (typeof ensureValidSquadAndStarters === 'function') {
    ensureValidSquadAndStarters(club);
  }
  if (!club.isPlayer && typeof autoSelectStarters === 'function') {
    autoSelectStarters(club);
  }
  return club;
}

// セーブ容量圧縮：competitions 内の重複クラブ参照から巨大な players / youthSquad 等を除外して軽量クローンを返す
function dehydrateCompetitionsForSave(comps) {
  if (!comps || typeof comps !== 'object') return comps;

  const engClubIds = new Set();
  if (typeof gameState !== 'undefined') {
    if (Array.isArray(gameState.clubs)) {
      gameState.clubs.forEach(c => { if (c && c.id) engClubIds.add(c.id); });
    }
    const d2 = comps.championship && comps.championship.clubs;
    if (Array.isArray(d2)) {
      d2.forEach(c => { if (c && c.id) engClubIds.add(c.id); });
    }
    const d3 = comps.leagueOne && comps.leagueOne.clubs;
    if (Array.isArray(d3)) {
      d3.forEach(c => { if (c && c.id) engClubIds.add(c.id); });
    }
    const d4 = comps.leagueTwo && comps.leagueTwo.clubs;
    if (Array.isArray(d4)) {
      d4.forEach(c => { if (c && c.id) engClubIds.add(c.id); });
    }
  }

  const euroListIdSet = new Set();
  if (typeof gameState !== 'undefined' && Array.isArray(gameState.euroTransferList)) {
    gameState.euroTransferList.forEach(ep => { if (ep && ep.id) euroListIdSet.add(ep.id); });
  }

  const foreignClubPlayers = {};
  const collectForeignPlayers = (c) => {
    if (!c || typeof c !== 'object' || !c.id) return;
    if (engClubIds.has(c.id) || c.country === 'ENG') return;
    if (Array.isArray(c.players) && c.players.length > 0 && !foreignClubPlayers[c.id]) {
      // euroTransferList に正本がある選手は重複保存せず、独自選手のみ6能力パック付きで保存
      const uniqueOnly = c.players.filter(p => p && p.id && !euroListIdSet.has(p.id) && !p._isMatchPlaceholder);
      if (uniqueOnly.length > 0) {
        foreignClubPlayers[c.id] = uniqueOnly.map(p => {
          if (typeof compactPlayerForSave === 'function') return compactPlayerForSave(p, true);
          const { valueHistory, seasonHistory, avatarData, ...rest } = p;
          return rest;
        });
      }
    }
  };

  const slimScorer = (s) => {
    if (!s || typeof s !== 'object') return s;
    return {
      minute: s.minute,
      name: s.name || (s.scorer && s.scorer.name) || '',
      scorer: s.scorer ? { id: s.scorer.id, name: s.scorer.name } : null,
      assister: s.assister ? { id: s.assister.id, name: s.assister.name } : null
    };
  };

  const slimSubEvent = (ev) => {
    if (!ev || typeof ev !== 'object') return ev;
    return {
      minute: ev.minute,
      clubId: ev.clubId,
      outPlayer: ev.outPlayer ? { id: ev.outPlayer.id, name: ev.outPlayer.name, pos: ev.outPlayer.pos, squadNumber: ev.outPlayer.squadNumber } : null,
      inPlayer: ev.inPlayer ? { id: ev.inPlayer.id, name: ev.inPlayer.name, pos: ev.inPlayer.pos, squadNumber: ev.inPlayer.squadNumber } : null
    };
  };

  const slimRedCard = (ev) => {
    if (!ev || typeof ev !== 'object') return ev;
    return {
      minute: ev.minute,
      clubId: ev.clubId,
      player: ev.player ? { id: ev.player.id, name: ev.player.name, pos: ev.player.pos } : null
    };
  };

  const slimClub = (c) => {
    if (!c || typeof c !== 'object') return c;
    collectForeignPlayers(c);
    return {
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      shortCode: c.shortCode,
      city: c.city,
      country: c.country,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      pattern: c.pattern,
      shape: c.shape,
      emblem: c.emblem,
      basePower: c.basePower,
      isPlayer: Boolean(c.isPlayer),
      avgOvr: c.avgOvr,
      played: c.played || 0,
      won: c.won || 0,
      drawn: c.drawn || 0,
      lost: c.lost || 0,
      gf: c.gf || 0,
      ga: c.ga || 0,
      gd: c.gd || 0,
      pts: c.pts || 0,
      ...(c.seasonTeamStats && typeof c.seasonTeamStats === 'object' ? { seasonTeamStats: c.seasonTeamStats } : {})
    };
  };

  const slimMatch = (m, minimal = false) => {
    if (!m || typeof m !== 'object') return m;
    const out = { ...m };
    if (out.homeClub) {
      collectForeignPlayers(out.homeClub);
      if (!out.homeId && out.homeClub.id) out.homeId = out.homeClub.id;
      delete out.homeClub;
    }
    if (out.awayClub) {
      collectForeignPlayers(out.awayClub);
      if (!out.awayId && out.awayClub.id) out.awayId = out.awayClub.id;
      delete out.awayClub;
    }
    if (out.winnerClub) {
      collectForeignPlayers(out.winnerClub);
      if (!out.winnerId && out.winnerClub.id) out.winnerId = out.winnerClub.id;
      delete out.winnerClub;
    }
    if (out.otherHomeClub) {
      collectForeignPlayers(out.otherHomeClub);
      if (!out.otherHomeId && out.otherHomeClub.id) out.otherHomeId = out.otherHomeClub.id;
      delete out.otherHomeClub;
    }
    if (out.otherAwayClub) {
      collectForeignPlayers(out.otherAwayClub);
      if (!out.otherAwayId && out.otherAwayClub.id) out.otherAwayId = out.otherAwayClub.id;
      delete out.otherAwayClub;
    }
    if (minimal && !out.isPlayerMatch) {
      delete out.momClub;
      delete out.momPlayer;
      delete out.homeScorers;
      delete out.awayScorers;
      delete out.homeSubEvents;
      delete out.awaySubEvents;
      delete out.redCardEvents;
      delete out.yellowCardEvents;
      return out;
    }
    if (m.momClub) out.momClub = slimClub(m.momClub);
    if (m.momPlayer) {
      out.momPlayer = {
        id: m.momPlayer.id,
        name: m.momPlayer.name,
        squadNumber: m.momPlayer.squadNumber,
        pos: m.momPlayer.pos,
        assignedPos: m.momPlayer.assignedPos
      };
    }
    if (Array.isArray(m.homeScorers)) out.homeScorers = m.homeScorers.map(slimScorer);
    if (Array.isArray(m.awayScorers)) out.awayScorers = m.awayScorers.map(slimScorer);
    if (Array.isArray(m.homeSubEvents)) out.homeSubEvents = m.homeSubEvents.map(slimSubEvent);
    if (Array.isArray(m.awaySubEvents)) out.awaySubEvents = m.awaySubEvents.map(slimSubEvent);
    if (Array.isArray(m.redCardEvents)) out.redCardEvents = m.redCardEvents.map(slimRedCard);
    return out;
  };

  const result = {};
  for (const [key, comp] of Object.entries(comps)) {
    if (!comp || typeof comp !== 'object' || key === '_foreignClubPlayers') {
      continue;
    }
    // 下部リーグ正本（championship / leagueOne / leagueTwo.clubs）は選手データを保持しつつ日程データ内の重いクラブ/選手埋め込みをID参照化
    if (key === 'championship' || key === 'leagueOne' || key === 'leagueTwo') {
      const lowerCopy = { ...comp };
      if (Array.isArray(comp.schedule)) {
        lowerCopy.schedule = comp.schedule.map(wk => Array.isArray(wk) ? wk.map(m => slimMatch(m, true)) : wk);
      }
      result[key] = lowerCopy;
      continue;
    }
    const copy = { ...comp };
    // pots は初期シード振り分け用の一時配列であり、保存データ容量（約1MB）を圧迫するため除外する
    if ('pots' in copy) {
      delete copy.pots;
    }
    if (Array.isArray(comp.participants)) {
      copy.participants = comp.participants.map(slimClub);
    }
    if (Array.isArray(comp.top8Direct)) {
      copy.top8Direct = comp.top8Direct.map(slimClub);
    }
    if (Array.isArray(comp.matches)) {
      copy.matches = comp.matches.map(m => slimMatch(m, false));
    }
    if (Array.isArray(comp.leagueSchedule)) {
      copy.leagueSchedule = comp.leagueSchedule.map(md => Array.isArray(md) ? md.map(m => slimMatch(m, true)) : md);
    }
    if (Array.isArray(comp.playoffs)) {
      copy.playoffs = comp.playoffs.map(m => slimMatch(m, false));
    }
    if (comp.rounds && typeof comp.rounds === 'object') {
      const newRounds = {};
      for (const [rKey, arr] of Object.entries(comp.rounds)) {
        newRounds[rKey] = Array.isArray(arr) ? arr.map(m => slimMatch(m, false)) : arr;
      }
      copy.rounds = newRounds;
    }
    if (comp.winner) {
      copy.winner = slimClub(comp.winner);
    }
    result[key] = copy;
  }
  if (Object.keys(foreignClubPlayers).length > 0) {
    result._foreignClubPlayers = foreignClubPlayers;
  }
  return result;
}

// セーブデータ読み込み後に competitions 内のクラブ参照を正本へ再結合する
function rehydrateCompetitionsClubRefs() {
  if (!gameState || !gameState.competitions) return;
  const clubMap = new Map();
  const engClubIds = new Set();
  if (Array.isArray(gameState.clubs)) {
    gameState.clubs.forEach(c => { if (c && c.id) { clubMap.set(c.id, c); engClubIds.add(c.id); } });
  }
  const d2Clubs = gameState.competitions.championship && gameState.competitions.championship.clubs;
  if (Array.isArray(d2Clubs)) {
    d2Clubs.forEach(c => { if (c && c.id) { clubMap.set(c.id, c); engClubIds.add(c.id); } });
  }
  const d3Clubs = gameState.competitions.leagueOne && gameState.competitions.leagueOne.clubs;
  if (Array.isArray(d3Clubs)) {
    d3Clubs.forEach(c => { if (c && c.id) { clubMap.set(c.id, c); engClubIds.add(c.id); } });
  }
  const d4Clubs = gameState.competitions.leagueTwo && gameState.competitions.leagueTwo.clubs;
  if (Array.isArray(d4Clubs)) {
    d4Clubs.forEach(c => { if (c && c.id) { clubMap.set(c.id, c); engClubIds.add(c.id); } });
  }

  const foreignPlayersMap = (gameState.competitions && gameState.competitions._foreignClubPlayers) || {};
  const euroPlayersByClub = new Map();
  if (Array.isArray(gameState.euroTransferList)) {
    gameState.euroTransferList.forEach(ep => {
      if (!ep || ep.isRetired) return;
      const cid = ep.euroClubId || ep.clubId;
      if (!cid) return;
      if (!euroPlayersByClub.has(cid)) euroPlayersByClub.set(cid, []);
      euroPlayersByClub.get(cid).push(ep);
    });
  }
  const hydrateForeignList = (arr) => arr.map(p => (typeof hydrateCompactedPlayer === 'function' ? hydrateCompactedPlayer(p) : p));
  const resolveClubRef = (rawClub, fallbackId) => {
    const cid = (rawClub && rawClub.id) || fallbackId;
    if (!cid) return rawClub;
    if (clubMap.has(cid)) {
      const existing = clubMap.get(cid);
      if (!engClubIds.has(cid) && rawClub && Array.isArray(rawClub.players) && rawClub.players.length > 0 && (!Array.isArray(existing.players) || existing.players.length === 0)) {
        existing.players = hydrateForeignList(rawClub.players);
      }
      return existing;
    }
    if (rawClub && typeof rawClub === 'object') {
      if ((!Array.isArray(rawClub.players) || rawClub.players.length === 0)) {
        if (Array.isArray(foreignPlayersMap[cid]) && foreignPlayersMap[cid].length > 0) {
          rawClub.players = hydrateForeignList(foreignPlayersMap[cid]);
        } else if (euroPlayersByClub.has(cid)) {
          rawClub.players = euroPlayersByClub.get(cid).slice(0, 25);
        }
      }
      clubMap.set(cid, rawClub);
      return rawClub;
    }
    const regionalClub = resolveRegionalCupClubById(cid);
    if (regionalClub) {
      clubMap.set(cid, regionalClub);
      return regionalClub;
    }
    return rawClub;
  };

  const relinkMatch = (m) => {
    if (!m) return;
    if (m.homeClub || m.homeId) m.homeClub = resolveClubRef(m.homeClub, m.homeId);
    if (m.awayClub || m.awayId) m.awayClub = resolveClubRef(m.awayClub, m.awayId);
    if (m.winnerClub || m.winnerId) m.winnerClub = resolveClubRef(m.winnerClub, m.winnerId);
    const oHomeId = m.otherHomeId || (m.otherHomeClub && m.otherHomeClub.id);
    const oAwayId = m.otherAwayId || (m.otherAwayClub && m.otherAwayClub.id);
    if (m.otherHomeClub || oHomeId) m.otherHomeClub = resolveClubRef(m.otherHomeClub, oHomeId);
    if (m.otherAwayClub || oAwayId) m.otherAwayClub = resolveClubRef(m.otherAwayClub, oAwayId);
  };

  ['leagueCup', 'nationalCup', 'leagueTrophy', 'championsCup', 'europaCup', 'conferenceCup', 'promotionPlayoff'].forEach(k => {
    const comp = gameState.competitions[k];
    if (!comp) return;
    if (Array.isArray(comp.participants)) {
      comp.participants = comp.participants.map(p => {
        if (!p || !p.id) return p;
        if (engClubIds.has(p.id)) {
          const canonical = clubMap.get(p.id);
          if (canonical) {
            p.players = canonical.players;
            p.manager = canonical.manager;
            p.coaches = canonical.coaches;
            p.formation = canonical.formation;
            p.tactic = canonical.tactic;
            p.basePower = canonical.basePower || p.basePower;
            if (p.seasonTeamStats && typeof p.seasonTeamStats === 'object') {
              if (!canonical.seasonTeamStats || typeof canonical.seasonTeamStats !== 'object') canonical.seasonTeamStats = {};
              for (const [sk, sv] of Object.entries(p.seasonTeamStats)) {
                if (sv && sv.played > 0 && (!canonical.seasonTeamStats[sk] || (canonical.seasonTeamStats[sk].played || 0) < sv.played)) {
                  canonical.seasonTeamStats[sk] = sv;
                }
              }
            }
            p.seasonTeamStats = canonical.seasonTeamStats || p.seasonTeamStats;
          }
          return p;
        }
        return resolveClubRef(p, p.id);
      });
    }
    if (Array.isArray(comp.top8Direct)) {
      comp.top8Direct = comp.top8Direct.map(c => resolveClubRef(c, c && c.id));
    }
    if (Array.isArray(comp.leagueSchedule)) {
      comp.leagueSchedule.forEach(md => {
        if (Array.isArray(md)) md.forEach(relinkMatch);
      });
    }
    if (Array.isArray(comp.playoffs)) comp.playoffs.forEach(relinkMatch);
    if (comp.rounds && typeof comp.rounds === 'object') {
      Object.values(comp.rounds).forEach(arr => {
        if (Array.isArray(arr)) arr.forEach(relinkMatch);
      });
    }
    if (comp.winner) {
      comp.winner = resolveClubRef(comp.winner, comp.winner.id);
    }
  });

  ['championship', 'leagueOne', 'leagueTwo'].forEach(divCompKey => {
    const lowerComp = gameState.competitions[divCompKey];
    if (lowerComp && Array.isArray(lowerComp.schedule)) {
      lowerComp.schedule.forEach(wk => {
        if (Array.isArray(wk)) wk.forEach(relinkMatch);
      });
    }
  });

  const pre = gameState.competitions.preseasonCup;
  if (pre) {
    if (Array.isArray(pre.participants)) {
      pre.participants = pre.participants.map(c => c ? resolveClubRef(c, c.id) : c);
    }
    if (Array.isArray(pre.matches)) {
      pre.matches.forEach(relinkMatch);
    }
  }
  const promoPo = gameState.competitions.promotionPlayoff;
  if (promoPo && promoPo.resultSummary && promoPo.resultSummary.winner) {
    promoPo.resultSummary.winner = resolveClubRef(promoPo.resultSummary.winner, promoPo.resultSummary.winner.id || promoPo.resultSummary.winnerId);
  }
  if (gameState.competitions._foreignClubPlayers) {
    delete gameState.competitions._foreignClubPlayers;
  }
  if (typeof syncAllEuropeanCompetitionClubPlayers === 'function') {
    syncAllEuropeanCompetitionClubPlayers();
  }
}

function sortDivStandingsList(clubs) {
  return [...(clubs || [])].filter(Boolean).sort((a, b) =>
    (b.pts || 0) - (a.pts || 0) || (b.gd || 0) - (a.gd || 0) || (b.gf || 0) - (a.gf || 0) || String(a.id || '').localeCompare(String(b.id || ''))
  );
}

// 2部〜4部 昇格プレーオフ（現実準拠）
// - D2(2部): 3〜8位の6チーム制（準々決勝エリミネーター 5位vs8位・6位vs7位 上位ホーム一発勝負 -> 準決勝 3位/4位シード＋H&A2戦合計 -> 決勝中立地一発勝負）
// - D3(3部): 3〜6位の4チーム制（準決勝 3位vs6位・4位vs5位 H&A2戦合計 -> 決勝中立地一発勝負）
// - D4(4部): 4〜7位の4チーム制（準決勝 4位vs7位・5位vs6位 H&A2戦合計 -> 決勝中立地一発勝負）
function runDivisionPromotionPlayoff(sortedClubs, divKey, autoCount) {
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(divKey) : null;
  const poTeamCount = (divMeta && divMeta.playoffTeamsCount)
    ? divMeta.playoffTeamsCount
    : (divKey === 'd2' ? 6 : 4);
  if (!Array.isArray(sortedClubs) || sortedClubs.length < autoCount + poTeamCount) return null;

  const poClubs = sortedClubs.slice(autoCount, autoCount + poTeamCount);
  const simTwoLeg = (lowSeed, highSeed) => {
    const leg1 = simKnockoutMatch(lowSeed, highSeed, 'promotionPlayoff', { roundKey: 'SF', legNumber: 1 });
    const leg2 = simKnockoutMatch(highSeed, lowSeed, 'promotionPlayoff', {
      roundKey: 'SF',
      legNumber: 2,
      aggHomeBefore: leg1.awayScore,
      aggAwayBefore: leg1.homeScore
    });
    const lowAgg = leg1.homeScore + leg2.awayScore;
    const highAgg = leg1.awayScore + leg2.homeScore;
    const winner = leg2.winnerClub || (lowAgg > highAgg ? lowSeed : highSeed);
    const decidedByPk = leg2.pkHome != null && leg2.pkAway != null;
    return {
      lowSeedId: lowSeed.id,
      lowSeedName: lowSeed.name,
      highSeedId: highSeed.id,
      highSeedName: highSeed.name,
      leg1: `${leg1.homeScore}-${leg1.awayScore}`,
      leg2: `${leg2.homeScore}-${leg2.awayScore}`,
      lowAgg,
      highAgg,
      isExtraTime: Boolean(leg2.isExtraTime),
      decidedByPk,
      pkScore: decidedByPk ? `${leg2.pkAway}-${leg2.pkHome}` : null,
      winner
    };
  };

  let eliminators = [];
  let sfA;
  let sfB;

  if (poTeamCount === 6) {
    // 6チーム制（3〜8位）：5位(idx2) vs 8位(idx5)、6位(idx3) vs 7位(idx4)（上位ホーム一発勝負）
    const simEliminator = (homeSeed, awaySeed, homeRank, awayRank) => {
      const m = simKnockoutMatch(homeSeed, awaySeed, 'promotionPlayoff', { roundKey: 'QF' });
      const winner = m.winnerClub || (m.winnerId === homeSeed.id ? homeSeed : awaySeed);
      const winnerSeedIdx = winner.id === homeSeed.id ? (homeRank - autoCount - 1) : (awayRank - autoCount - 1);
      return {
        homeId: homeSeed.id,
        homeName: homeSeed.name,
        homeRank,
        awayId: awaySeed.id,
        awayName: awaySeed.name,
        awayRank,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        isExtraTime: Boolean(m.isExtraTime),
        decidedByPk: m.pkHome !== null,
        pkScore: m.pkHome !== null ? `${m.pkHome}-${m.pkAway}` : null,
        winnerId: winner.id,
        winnerName: winner.name,
        winner,
        winnerSeedIdx
      };
    };

    const qf1 = simEliminator(poClubs[2], poClubs[5], autoCount + 3, autoCount + 6);
    const qf2 = simEliminator(poClubs[3], poClubs[4], autoCount + 4, autoCount + 5);
    eliminators = [
      {
        homeId: qf1.homeId, homeName: qf1.homeName, homeRank: qf1.homeRank,
        awayId: qf1.awayId, awayName: qf1.awayName, awayRank: qf1.awayRank,
        homeScore: qf1.homeScore, awayScore: qf1.awayScore,
        isExtraTime: qf1.isExtraTime, decidedByPk: qf1.decidedByPk, pkScore: qf1.pkScore,
        winnerId: qf1.winnerId, winnerName: qf1.winnerName
      },
      {
        homeId: qf2.homeId, homeName: qf2.homeName, homeRank: qf2.homeRank,
        awayId: qf2.awayId, awayName: qf2.awayName, awayRank: qf2.awayRank,
        homeScore: qf2.homeScore, awayScore: qf2.awayScore,
        isExtraTime: qf2.isExtraTime, decidedByPk: qf2.decidedByPk, pkScore: qf2.pkScore,
        winnerId: qf2.winnerId, winnerName: qf2.winnerName
      }
    ];

    // リシード：3位(poClubs[0]) vs 下位シード勝者、4位(poClubs[1]) vs 上位シード勝者
    const [higherAdv, lowerAdv] = qf1.winnerSeedIdx < qf2.winnerSeedIdx
      ? [qf1.winner, qf2.winner]
      : [qf2.winner, qf1.winner];
    sfA = simTwoLeg(lowerAdv, poClubs[0]);
    sfB = simTwoLeg(higherAdv, poClubs[1]);
  } else {
    // 4チーム制（D3: 3〜6位 / D4: 4〜7位）
    sfA = simTwoLeg(poClubs[3], poClubs[0]);
    sfB = simTwoLeg(poClubs[2], poClubs[1]);
  }

  const fin = simKnockoutMatch(sfA.winner, sfB.winner, 'promotionPlayoff', { roundKey: 'FINAL' });
  const finWinner = fin.winnerClub || (fin.winnerId === sfA.winner.id ? sfA.winner : sfB.winner);
  return {
    divKey,
    format: poTeamCount === 6 ? '6-team' : '4-team',
    autoCount,
    playoffStartRank: autoCount + 1,
    playoffEndRank: autoCount + poTeamCount,
    participants: poClubs.map((c, idx) => ({ id: c.id, name: c.name, rank: autoCount + idx + 1 })),
    eliminators,
    semifinals: [
      { lowSeedName: sfA.lowSeedName, highSeedName: sfA.highSeedName, leg1: sfA.leg1, leg2: sfA.leg2, agg: `${sfA.lowAgg}-${sfA.highAgg}`, isExtraTime: sfA.isExtraTime, decidedByPk: sfA.decidedByPk, pkScore: sfA.pkScore, winnerId: sfA.winner.id, winnerName: sfA.winner.name },
      { lowSeedName: sfB.lowSeedName, highSeedName: sfB.highSeedName, leg1: sfB.leg1, leg2: sfB.leg2, agg: `${sfB.lowAgg}-${sfB.highAgg}`, isExtraTime: sfB.isExtraTime, decidedByPk: sfB.decidedByPk, pkScore: sfB.pkScore, winnerId: sfB.winner.id, winnerName: sfB.winner.name }
    ],
    finalMatch: {
      homeId: sfA.winner.id,
      homeName: sfA.winner.name,
      awayId: sfB.winner.id,
      awayName: sfB.winner.name,
      homeScore: fin.homeScore,
      awayScore: fin.awayScore,
      ftHomeScore: fin.ftHomeScore,
      ftAwayScore: fin.ftAwayScore,
      isExtraTime: Boolean(fin.isExtraTime),
      decidedByPk: fin.pkHome !== null,
      pkScore: fin.pkHome !== null ? `${fin.pkHome}-${fin.pkAway}` : null,
      winnerId: finWinner.id,
      winnerName: finWinner.name
    },
    winner: finWinner
  };
}

// 昇降格判定のみ（自動昇格＋昇格PO勝者。シーズン終了時はクラブ配列を入れ替えず最終順位表の整合性を保持）
// 18クラブ制（GER / FRA）: 1部16位 vs 2部3位の2レグ入れ替え戦
function runRelegationPlayoffTwoLeg(d1Club, d2Club) {
  if (!d1Club || !d2Club) return null;
  const leg1 = simKnockoutMatch(d1Club, d2Club, 'promotionPlayoff', { roundKey: 'SF', legNumber: 1 });
  const leg2 = simKnockoutMatch(d2Club, d1Club, 'promotionPlayoff', {
    roundKey: 'SF',
    legNumber: 2,
    aggHomeBefore: leg1.awayScore,
    aggAwayBefore: leg1.homeScore
  });
  const d1Agg = leg1.homeScore + leg2.awayScore;
  const d2Agg = leg1.awayScore + leg2.homeScore;
  const winner = leg2.winnerClub || (d2Agg > d1Agg ? d2Club : d1Club);
  const d2Won = winner && winner.id === d2Club.id;
  const decidedByPk = leg2.pkHome != null && leg2.pkAway != null;
  return {
    type: 'relegation_playoff',
    d1ClubId: d1Club.id,
    d1ClubName: d1Club.name,
    d2ClubId: d2Club.id,
    d2ClubName: d2Club.name,
    leg1: `${leg1.homeScore}-${leg1.awayScore}`,
    leg2: `${leg2.homeScore}-${leg2.awayScore}`,
    d1Agg,
    d2Agg,
    isExtraTime: Boolean(leg2.isExtraTime),
    decidedByPk,
    pkScore: decidedByPk ? `${leg2.pkHome}-${leg2.pkAway}` : null,
    winner,
    winnerId: winner ? winner.id : d1Club.id,
    winnerName: winner ? winner.name : d1Club.name,
    d2Promoted: Boolean(d2Won)
  };
}

// ============================================================
// プレイアブル昇格・入替プレーオフ（全5カ国レギュレーション準拠）
// - ENG-D2: 6チーム制（3〜8位：QF一発→リシードSF2レグ→決勝中立地）
// - ENG-D3 (3〜6位) / ENG-D4 (4〜7位) / ESP-D2 (3〜6位) / ITA-D2 (3〜6位): 4チーム制（SF2レグ→決勝中立地）
// - GER / FRA: D1 16位 vs D2 3位 の2レグ入れ替え戦（D1 16位・D2 3位のどちらでもプレイアブル）
// ============================================================
function ensureCalendarDaysUpTo(targetIdx) {
  if (!gameState || !Array.isArray(gameState.calendar) || gameState.calendar.length === 0) return;
  const dayNames = ['日', '月', '火', '水', '木', '金', '土'];
  while (gameState.calendar.length <= targetIdx) {
    const last = gameState.calendar[gameState.calendar.length - 1];
    const nextDate = new Date(last.year, (last.month || 5) - 1, (last.day || 1) + 1);
    const y = nextDate.getFullYear();
    const m = nextDate.getMonth() + 1;
    const d = nextDate.getDate();
    const dow = nextDate.getDay();
    const dowName = dayNames[dow];
    gameState.calendar.push({
      dayIndex: gameState.calendar.length,
      year: y,
      month: m,
      day: d,
      dayOfWeek: dow,
      dayOfWeekName: dowName,
      dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      displayDate: `${y}年${m}月${d}日(${dowName})`,
      isMatchDay: false,
      matchWeek: null,
      matchFixture: null,
      isCupMatchDay: false,
      cupCompType: null,
      cupRoundKey: null,
      cupLabel: null,
      cupCode: null,
      cupLeg: null,
      windowOpen: false,
      isTransferDeadline: false,
      isIntlBreak: false,
      played: false,
      eventType: 'training',
      matchResult: null
    });
  }
}

function buildPromotionPlayoffResultSummary(comp) {
  if (!comp) return null;
  if (comp.type === 'relegation_playoff') {
    const sfMatch = comp.rounds && Array.isArray(comp.rounds.SF) ? comp.rounds.SF[0] : null;
    if (!sfMatch || !sfMatch.played) return null;
    const d1Club = sfMatch.homeClub || (typeof getClubById === 'function' ? getClubById(sfMatch.homeId) : null);
    const d2Club = sfMatch.awayClub || (typeof getClubById === 'function' ? getClubById(sfMatch.awayId) : null);
    const l1 = sfMatch.leg1 || { homeScore: 0, awayScore: 0 };
    const l2 = sfMatch.leg2 || { homeScore: 0, awayScore: 0 };
    const d1Agg = (l1.homeScore || 0) + (l2.awayScore || 0);
    const d2Agg = (l1.awayScore || 0) + (l2.homeScore || 0);
    const winner = sfMatch.winnerClub || (sfMatch.winnerId === (d2Club && d2Club.id) ? d2Club : d1Club);
    const d2Won = Boolean(winner && d2Club && winner.id === d2Club.id);
    const decidedByPk = l2.pkHome != null && l2.pkAway != null;
    return {
      type: 'relegation_playoff',
      d1ClubId: d1Club ? d1Club.id : sfMatch.homeId,
      d1ClubName: d1Club ? d1Club.name : '',
      d2ClubId: d2Club ? d2Club.id : sfMatch.awayId,
      d2ClubName: d2Club ? d2Club.name : '',
      leg1: `${l1.homeScore ?? 0}-${l1.awayScore ?? 0}`,
      leg2: `${l2.homeScore ?? 0}-${l2.awayScore ?? 0}`,
      d1Agg,
      d2Agg,
      isExtraTime: Boolean(l2.isExtraTime || sfMatch.isExtraTime),
      decidedByPk,
      pkScore: decidedByPk ? `${l2.pkHome}-${l2.pkAway}` : null,
      winner,
      winnerId: winner ? winner.id : (d1Club ? d1Club.id : null),
      winnerName: winner ? winner.name : (d1Club ? d1Club.name : ''),
      d2Promoted: d2Won
    };
  }

  const finMatch = comp.rounds && Array.isArray(comp.rounds.FINAL) ? comp.rounds.FINAL[0] : null;
  if (!finMatch || !finMatch.played) return null;
  const finWinner = finMatch.winnerClub || (typeof getClubById === 'function' ? getClubById(finMatch.winnerId) : null) || finMatch.homeClub;
  const eliminators = (comp.rounds && Array.isArray(comp.rounds.QF) ? comp.rounds.QF : []).map(m => {
    const hClub = m.homeClub || (typeof getClubById === 'function' ? getClubById(m.homeId) : null);
    const aClub = m.awayClub || (typeof getClubById === 'function' ? getClubById(m.awayId) : null);
    const wClub = m.winnerClub || (typeof getClubById === 'function' ? getClubById(m.winnerId) : null);
    return {
      homeId: m.homeId,
      homeName: hClub ? hClub.name : '',
      homeRank: m.homeRank || null,
      awayId: m.awayId,
      awayName: aClub ? aClub.name : '',
      awayRank: m.awayRank || null,
      homeScore: m.homeScore ?? 0,
      awayScore: m.awayScore ?? 0,
      isExtraTime: Boolean(m.isExtraTime),
      decidedByPk: m.pkHome != null && m.pkAway != null,
      pkScore: (m.pkHome != null && m.pkAway != null) ? `${m.pkHome}-${m.pkAway}` : null,
      winnerId: m.winnerId || (wClub ? wClub.id : null),
      winnerName: wClub ? wClub.name : ''
    };
  });
  const semifinals = (comp.rounds && Array.isArray(comp.rounds.SF) ? comp.rounds.SF : []).map(m => {
    const lowClub = m.homeClub || (typeof getClubById === 'function' ? getClubById(m.homeId) : null);
    const highClub = m.awayClub || (typeof getClubById === 'function' ? getClubById(m.awayId) : null);
    const wClub = m.winnerClub || (typeof getClubById === 'function' ? getClubById(m.winnerId) : null);
    const l1 = m.leg1 || { homeScore: 0, awayScore: 0 };
    const l2 = m.leg2 || { homeScore: 0, awayScore: 0 };
    const lowAgg = (l1.homeScore || 0) + (l2.awayScore || 0);
    const highAgg = (l1.awayScore || 0) + (l2.homeScore || 0);
    const decidedByPk = l2.pkHome != null && l2.pkAway != null;
    return {
      lowSeedName: lowClub ? lowClub.name : '',
      highSeedName: highClub ? highClub.name : '',
      leg1: `${l1.homeScore ?? 0}-${l1.awayScore ?? 0}`,
      leg2: `${l2.homeScore ?? 0}-${l2.awayScore ?? 0}`,
      agg: `${lowAgg}-${highAgg}`,
      isExtraTime: Boolean(l2.isExtraTime || m.isExtraTime),
      decidedByPk,
      pkScore: decidedByPk ? `${l2.pkAway}-${l2.pkHome}` : null,
      winnerId: m.winnerId || (wClub ? wClub.id : null),
      winnerName: wClub ? wClub.name : ''
    };
  });
  const fHome = finMatch.homeClub || (typeof getClubById === 'function' ? getClubById(finMatch.homeId) : null);
  const fAway = finMatch.awayClub || (typeof getClubById === 'function' ? getClubById(finMatch.awayId) : null);
  return {
    divKey: comp.divKey,
    format: comp.type,
    autoCount: comp.autoCount || 2,
    playoffStartRank: comp.playoffStartRank || 3,
    playoffEndRank: comp.playoffEndRank || 6,
    participants: (comp.participants || []).map((c, idx) => ({ id: c.id, name: c.name, rank: c._poRank || ((comp.autoCount || 2) + idx + 1) })),
    eliminators,
    semifinals,
    finalMatch: {
      homeId: finMatch.homeId,
      homeName: fHome ? fHome.name : '',
      awayId: finMatch.awayId,
      awayName: fAway ? fAway.name : '',
      homeScore: finMatch.homeScore ?? 0,
      awayScore: finMatch.awayScore ?? 0,
      ftHomeScore: finMatch.ftHomeScore ?? finMatch.homeScore ?? 0,
      ftAwayScore: finMatch.ftAwayScore ?? finMatch.awayScore ?? 0,
      isExtraTime: Boolean(finMatch.isExtraTime),
      decidedByPk: finMatch.pkHome != null && finMatch.pkAway != null,
      pkScore: (finMatch.pkHome != null && finMatch.pkAway != null) ? `${finMatch.pkHome}-${finMatch.pkAway}` : null,
      winnerId: finWinner ? finWinner.id : finMatch.winnerId,
      winnerName: finWinner ? finWinner.name : ''
    },
    winner: finWinner
  };
}

function simPromotionPlayoffSingleMatchObj(m, roundKey, legNumber = null) {
  if (!m) return;
  const hClub = m.homeClub || (typeof getClubById === 'function' ? getClubById(m.homeId) : null);
  const aClub = m.awayClub || (typeof getClubById === 'function' ? getClubById(m.awayId) : null);
  if (!hClub || !aClub) return;

  if (m.isTwoLeg) {
    if ((legNumber === 1 || legNumber == null) && m.leg1 && !m.leg1.played) {
      const r1 = simKnockoutMatch(hClub, aClub, 'promotionPlayoff', { roundKey, legNumber: 1 });
      m.leg1.played = true;
      m.leg1.homeScore = r1.homeScore;
      m.leg1.awayScore = r1.awayScore;
    }
    if ((legNumber === 2 || legNumber == null) && m.leg2 && !m.leg2.played) {
      if (m.leg1 && !m.leg1.played) {
        const r1 = simKnockoutMatch(hClub, aClub, 'promotionPlayoff', { roundKey, legNumber: 1 });
        m.leg1.played = true;
        m.leg1.homeScore = r1.homeScore;
        m.leg1.awayScore = r1.awayScore;
      }
      const r2 = simKnockoutMatch(aClub, hClub, 'promotionPlayoff', {
        roundKey,
        legNumber: 2,
        aggHomeBefore: m.leg1 ? m.leg1.awayScore : 0,
        aggAwayBefore: m.leg1 ? m.leg1.homeScore : 0
      });
      m.leg2.played = true;
      m.leg2.homeScore = r2.homeScore;
      m.leg2.awayScore = r2.awayScore;
      m.leg2.ftHomeScore = r2.ftHomeScore;
      m.leg2.ftAwayScore = r2.ftAwayScore;
      m.leg2.isExtraTime = Boolean(r2.isExtraTime);
      m.leg2.pkHome = r2.pkHome;
      m.leg2.pkAway = r2.pkAway;
      m.aggHome = (m.leg1 ? m.leg1.homeScore : 0) + r2.awayScore;
      m.aggAway = (m.leg1 ? m.leg1.awayScore : 0) + r2.homeScore;
      m.homeScore = m.aggHome;
      m.awayScore = m.aggAway;
      m.isExtraTime = Boolean(r2.isExtraTime);
      m.pkHome = r2.pkAway;
      m.pkAway = r2.pkHome;
      const wClub = r2.winnerClub || (m.aggHome > m.aggAway ? hClub : aClub);
      m.winnerId = wClub.id;
      m.winnerClub = wClub;
      m.played = true;
    }
  } else if (!m.played) {
    const r = simKnockoutMatch(hClub, aClub, 'promotionPlayoff', { roundKey });
    m.homeScore = r.homeScore;
    m.awayScore = r.awayScore;
    m.ftHomeScore = r.ftHomeScore;
    m.ftAwayScore = r.ftAwayScore;
    m.isExtraTime = Boolean(r.isExtraTime);
    m.pkHome = r.pkHome;
    m.pkAway = r.pkAway;
    const wClub = r.winnerClub || (r.winnerId === hClub.id ? hClub : aClub);
    m.winnerId = wClub.id;
    m.winnerClub = wClub;
    m.played = true;
  }
}

function buildPromotionPlayoffSfFromQf(comp) {
  if (!comp || comp.type !== '6-team' || !comp.rounds || !Array.isArray(comp.rounds.QF)) return;
  if (Array.isArray(comp.rounds.SF) && comp.rounds.SF.length > 0) return;
  if (!comp.rounds.QF.every(m => m && m.played)) return;
  const qf1 = comp.rounds.QF[0];
  const qf2 = comp.rounds.QF[1];
  const w1 = qf1.winnerClub || (typeof getClubById === 'function' ? getClubById(qf1.winnerId) : null);
  const w2 = qf2.winnerClub || (typeof getClubById === 'function' ? getClubById(qf2.winnerId) : null);
  const s1 = qf1.winnerId === qf1.homeId ? 2 : 5; // 5位(idx2) or 8位(idx5)
  const s2 = qf2.winnerId === qf2.homeId ? 3 : 4; // 6位(idx3) or 7位(idx4)
  const [higherAdv, lowerAdv] = s1 < s2 ? [w1, w2] : [w2, w1];
  const seed3 = comp.participants && comp.participants[0];
  const seed4 = comp.participants && comp.participants[1];
  if (lowerAdv && seed3 && higherAdv && seed4) {
    comp.rounds.SF = [
      createKnockoutPairMatch(lowerAdv, seed3, true),
      createKnockoutPairMatch(higherAdv, seed4, true)
    ];
  }
}

function markRemainingPromotionPlayoffDaysPlayed() {
  if (!gameState || !Array.isArray(gameState.calendar)) return;
  gameState.calendar.forEach(d => {
    if (d && d.cupCompType === 'promotionPlayoff') {
      d.played = true;
    }
  });
}

function finishRemainingPromotionPlayoffInBackground(comp) {
  if (!comp || comp.completed) return;
  if (comp.type === '6-team' && comp.rounds && Array.isArray(comp.rounds.QF)) {
    comp.rounds.QF.forEach(m => { if (!m.played) simPromotionPlayoffSingleMatchObj(m, 'QF'); });
    buildPromotionPlayoffSfFromQf(comp);
  }
  if (comp.rounds && Array.isArray(comp.rounds.SF)) {
    comp.rounds.SF.forEach(m => { if (!m.played) simPromotionPlayoffSingleMatchObj(m, 'SF', null); });
  }
  if (comp.type !== 'relegation_playoff') {
    if ((!comp.rounds.FINAL || comp.rounds.FINAL.length === 0) && comp.rounds.SF && comp.rounds.SF.length >= 2) {
      const wA = comp.rounds.SF[0].winnerClub || (typeof getClubById === 'function' ? getClubById(comp.rounds.SF[0].winnerId) : null);
      const wB = comp.rounds.SF[1].winnerClub || (typeof getClubById === 'function' ? getClubById(comp.rounds.SF[1].winnerId) : null);
      if (wA && wB) {
        comp.rounds.FINAL = [createKnockoutPairMatch(wA, wB, false)];
      }
    }
    if (comp.rounds && Array.isArray(comp.rounds.FINAL)) {
      comp.rounds.FINAL.forEach(m => { if (!m.played) simPromotionPlayoffSingleMatchObj(m, 'FINAL'); });
    }
  }
  comp.completed = true;
  comp.resultSummary = buildPromotionPlayoffResultSummary(comp);
  comp.winner = comp.resultSummary ? comp.resultSummary.winner : null;
  markRemainingPromotionPlayoffDaysPlayed();
}

function advancePromotionPlayoffRound(roundKey, legNumber = null, skipPlayerMatch = false) {
  const comp = gameState && gameState.competitions && gameState.competitions.promotionPlayoff;
  if (!comp || comp.completed) return;
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  const pId = playerClub ? playerClub.id : null;
  const matches = comp.rounds && Array.isArray(comp.rounds[roundKey]) ? comp.rounds[roundKey] : [];

  matches.forEach(m => {
    if (!m) return;
    const isPlayer = pId && (m.homeId === pId || m.awayId === pId);
    if (skipPlayerMatch && isPlayer) return;
    simPromotionPlayoffSingleMatchObj(m, roundKey, legNumber);
  });

  if (roundKey === 'QF' && matches.every(m => m && m.played)) {
    buildPromotionPlayoffSfFromQf(comp);
    const playerSurvived = pId && Array.isArray(comp.rounds.SF) && comp.rounds.SF.some(m => m.homeId === pId || m.awayId === pId);
    if (!playerSurvived) {
      finishRemainingPromotionPlayoffInBackground(comp);
    }
  } else if (roundKey === 'SF') {
    const allSfDone = matches.length > 0 && matches.every(m => m && m.played);
    if (allSfDone) {
      if (comp.type === 'relegation_playoff') {
        comp.completed = true;
        comp.resultSummary = buildPromotionPlayoffResultSummary(comp);
        comp.winner = comp.resultSummary ? comp.resultSummary.winner : null;
        markRemainingPromotionPlayoffDaysPlayed();
      } else {
        const wA = matches[0] && (matches[0].winnerClub || (typeof getClubById === 'function' ? getClubById(matches[0].winnerId) : null));
        const wB = matches[1] && (matches[1].winnerClub || (typeof getClubById === 'function' ? getClubById(matches[1].winnerId) : null));
        if (wA && wB && (!comp.rounds.FINAL || comp.rounds.FINAL.length === 0)) {
          comp.rounds.FINAL = [createKnockoutPairMatch(wA, wB, false)];
        }
        const playerSurvived = pId && Array.isArray(comp.rounds.FINAL) && comp.rounds.FINAL.some(m => m.homeId === pId || m.awayId === pId);
        if (!playerSurvived) {
          finishRemainingPromotionPlayoffInBackground(comp);
        }
      }
    }
  } else if (roundKey === 'FINAL' && matches.every(m => m && m.played)) {
    comp.completed = true;
    comp.resultSummary = buildPromotionPlayoffResultSummary(comp);
    comp.winner = comp.resultSummary ? comp.resultSummary.winner : null;
    markRemainingPromotionPlayoffDaysPlayed();
  }
}

function maybeSchedulePlayerPromotionPlayoff() {
  if (!gameState || gameState.isSeasonOver || gameState.isGameOver) return false;
  if (!gameState.competitions) gameState.competitions = {};
  if (gameState.competitions.promotionPlayoff) {
    // 既に生成済み：未完了で残りPO日程がある場合はシーズン終了を保留
    const existing = gameState.competitions.promotionPlayoff;
    if (!existing.completed) {
      const curIdx = Math.max(0, gameState.currentDayIndex || 0);
      const hasPendingPoDay = Array.isArray(gameState.calendar) && gameState.calendar.some((d, idx) => idx >= curIdx && d && d.cupCompType === 'promotionPlayoff' && !d.played);
      if (hasPendingPoDay) return true;
      finishRemainingPromotionPlayoffInBackground(existing);
    }
    return false;
  }

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  if (!playerClub) return false;

  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const countryCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
  const useRelegationPlayoff = Boolean(countryCfg && countryCfg.relegationPlayoff);
  const playerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';

  // 他ディビジョンの残節を完走させて順位表を確定（特にGER/FRAのD1 16位 vs D2 3位判定に必須）
  if (typeof advanceIndependentOtherDivisionsForDay === 'function') {
    const maxCalIdx = Array.isArray(gameState.calendar) ? gameState.calendar.length + 30 : 400;
    advanceIndependentOtherDivisionsForDay(maxCalIdx);
  }
  const catchUpLower = (divCompKey, advanceFn) => {
    const lc = gameState.competitions && gameState.competitions[divCompKey];
    if (!lc || !Array.isArray(lc.schedule) || typeof advanceFn !== 'function') return;
    let guard = 0;
    while ((lc.currentWeek || 0) < lc.schedule.length && guard < 60) {
      advanceFn();
      guard++;
    }
  };
  if (playerDiv !== 'd2') catchUpLower('championship', typeof advanceChampionshipWeek === 'function' ? advanceChampionshipWeek : null);
  if (activeCC === 'ENG' && playerDiv !== 'd3') catchUpLower('leagueOne', typeof advanceLeagueOneWeek === 'function' ? advanceLeagueOneWeek : null);
  if (activeCC === 'ENG' && playerDiv !== 'd4') catchUpLower('leagueTwo', typeof advanceLeagueTwoWeek === 'function' ? advanceLeagueTwoWeek : null);

  const p1Sorted = typeof getSortedStandings === 'function' ? getSortedStandings() : sortDivStandingsList(gameState.clubs);
  const defaultD2Defs = getCountryD2Definitions(activeCC);
  const p2Sorted = sortDivStandingsList((gameState.competitions && gameState.competitions.championship && gameState.competitions.championship.clubs) || defaultD2Defs);
  const p3Sorted = activeCC === 'ENG' ? sortDivStandingsList((gameState.competitions && gameState.competitions.leagueOne && gameState.competitions.leagueOne.clubs) || LEAGUE_ONE_CLUBS_DEFINITIONS) : [];
  const p4Sorted = activeCC === 'ENG' ? sortDivStandingsList((gameState.competitions && gameState.competitions.leagueTwo && gameState.competitions.leagueTwo.clubs) || LEAGUE_TWO_CLUBS_DEFINITIONS) : [];

  const curIdx = Math.max(0, gameState.currentDayIndex || 0);
  const assignPoDay = (offsetDays, roundKey, legNum, label) => {
    const targetIdx = curIdx + offsetDays;
    ensureCalendarDaysUpTo(targetIdx);
    const d = gameState.calendar[targetIdx];
    d.isCupMatchDay = true;
    d.cupCompType = 'promotionPlayoff';
    d.cupRoundKey = roundKey;
    d.cupLeg = legNum;
    d.cupLabel = label;
    d.cupCode = 'PO';
    d.played = false;
  };

  // パターン1: GER / FRA の 1部16位 vs 2部3位 2レグ入れ替え戦
  if (useRelegationPlayoff) {
    const d1PoClub = p1Sorted[Math.max(0, p1Sorted.length - 3)] || null;
    const d2PoClub = p2Sorted[2] || null;
    if (!d1PoClub || !d2PoClub) return false;
    const playerInRelPo = (d1PoClub.id === playerClub.id || d2PoClub.id === playerClub.id);
    if (!playerInRelPo) return false;

    const d1Code = typeof getDivisionCode === 'function' ? getDivisionCode('d1') : `${activeCC}-D1`;
    const d2Code = typeof getDivisionCode === 'function' ? getDivisionCode('d2') : `${activeCC}-D2`;
    const matchObj = createKnockoutPairMatch(d1PoClub, d2PoClub, true);
    gameState.competitions.promotionPlayoff = {
      type: 'relegation_playoff',
      divKey: 'd2',
      name: `${d1Code} / ${d2Code} 入替プレーオフ`,
      shortCode: 'PO',
      participants: [d1PoClub, d2PoClub],
      rounds: { SF: [matchObj] },
      completed: false,
      resultSummary: null,
      winner: null
    };
    assignPoDay(4, 'SF', 1, '入替PO 第1戦');
    assignPoDay(8, 'SF', 2, '入替PO 第2戦');
    if (typeof addDailyLog === 'function') {
      const oppName = d1PoClub.id === playerClub.id ? d2PoClub.name : d1PoClub.name;
      addDailyLog(`【入替プレーオフ】${d1Code}・${d2Code} 残留/昇格を懸けた2レグ入替戦（vs ${oppName}）の日程が組まれました。`);
    }
    return true;
  }

  // パターン2: D2〜D4 の昇格プレーオフ（ENG-D2: 6チーム制 / ENG-D3, ENG-D4, ESP-D2, ITA-D2: 4チーム制）
  if (playerDiv === 'd1') return false;
  const divMap = {
    d2: { sorted: p2Sorted, autoCount: 2 },
    d3: { sorted: p3Sorted, autoCount: 2 },
    d4: { sorted: p4Sorted, autoCount: 3 }
  };
  const info = divMap[playerDiv];
  if (!info || !Array.isArray(info.sorted)) return false;

  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(playerDiv) : null;
  const poTeamCount = (divMeta && divMeta.playoffTeamsCount) ? divMeta.playoffTeamsCount : (playerDiv === 'd2' ? 6 : 4);
  const autoCount = info.autoCount;
  if (info.sorted.length < autoCount + poTeamCount) return false;

  const poClubs = info.sorted.slice(autoCount, autoCount + poTeamCount);
  const playerPoIdx = poClubs.findIndex(c => c && c.id === playerClub.id);
  if (playerPoIdx < 0) return false;

  poClubs.forEach((c, idx) => { c._poRank = autoCount + idx + 1; });
  const divCode = typeof getDivisionCode === 'function' ? getDivisionCode(playerDiv) : playerDiv.toUpperCase();
  const isSixTeam = poTeamCount === 6;

  const comp = {
    type: isSixTeam ? '6-team' : '4-team',
    divKey: playerDiv,
    autoCount,
    playoffStartRank: autoCount + 1,
    playoffEndRank: autoCount + poTeamCount,
    name: `${divCode} 昇格プレーオフ`,
    shortCode: 'PO',
    participants: poClubs,
    rounds: { QF: [], SF: [], FINAL: [] },
    completed: false,
    resultSummary: null,
    winner: null
  };

  if (isSixTeam) {
    // 6チーム制（ENG-D2 3〜8位）：5位vs8位、6位vs7位（上位ホーム1発）
    const qf1 = createKnockoutPairMatch(poClubs[2], poClubs[5], false);
    qf1.homeRank = autoCount + 3;
    qf1.awayRank = autoCount + 6;
    const qf2 = createKnockoutPairMatch(poClubs[3], poClubs[4], false);
    qf2.homeRank = autoCount + 4;
    qf2.awayRank = autoCount + 5;
    comp.rounds.QF = [qf1, qf2];

    if (playerPoIdx >= 2) {
      // プレイヤーは5〜8位：QF（1発）から指揮
      gameState.competitions.promotionPlayoff = comp;
      assignPoDay(4, 'QF', null, '昇格PO 準々決勝');
      assignPoDay(8, 'SF', 1, '昇格PO 準決勝 第1戦');
      assignPoDay(12, 'SF', 2, '昇格PO 準決勝 第2戦');
      assignPoDay(19, 'FINAL', null, '昇格PO 決勝');
    } else {
      // プレイヤーは3〜4位（準決勝シード）：QFを裏で消化してSF対戦相手を確定
      simPromotionPlayoffSingleMatchObj(qf1, 'QF');
      simPromotionPlayoffSingleMatchObj(qf2, 'QF');
      buildPromotionPlayoffSfFromQf(comp);
      gameState.competitions.promotionPlayoff = comp;
      assignPoDay(5, 'SF', 1, '昇格PO 準決勝 第1戦');
      assignPoDay(9, 'SF', 2, '昇格PO 準決勝 第2戦');
      assignPoDay(16, 'FINAL', null, '昇格PO 決勝');
    }
  } else {
    // 4チーム制：PO4位vsPO1位、PO3位vsPO2位（下位シード第1戦H）
    comp.rounds.SF = [
      createKnockoutPairMatch(poClubs[3], poClubs[0], true),
      createKnockoutPairMatch(poClubs[2], poClubs[1], true)
    ];
    gameState.competitions.promotionPlayoff = comp;
    assignPoDay(5, 'SF', 1, '昇格PO 準決勝 第1戦');
    assignPoDay(9, 'SF', 2, '昇格PO 準決勝 第2戦');
    assignPoDay(16, 'FINAL', null, '昇格PO 決勝');
  }

  if (typeof addDailyLog === 'function') {
    const rankStr = `${autoCount + playerPoIdx + 1}位`;
    addDailyLog(`【昇格プレーオフ進出】${divCode}を${rankStr}で終え、昇格プレーオフ（${isSixTeam ? '6クラブ制' : '4クラブ制'}）へ進出しました！`);
  }
  return true;
}

function evaluatePromotionAndRelegation() {
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const countryCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
  const hasD3D4 = activeCC === 'ENG';
  const useRelegationPlayoff = Boolean(countryCfg && countryCfg.relegationPlayoff);
  const p1Sorted = typeof getSortedStandings === 'function' ? getSortedStandings() : sortDivStandingsList(gameState.clubs);
  const defaultD2Defs = getCountryD2Definitions(activeCC);
  const p2Sorted = sortDivStandingsList((gameState.competitions && gameState.competitions.championship && gameState.competitions.championship.clubs) || defaultD2Defs);
  const p3Sorted = hasD3D4 ? sortDivStandingsList((gameState.competitions && gameState.competitions.leagueOne && gameState.competitions.leagueOne.clubs) || LEAGUE_ONE_CLUBS_DEFINITIONS) : [];
  const p4Sorted = hasD3D4 ? sortDivStandingsList((gameState.competitions && gameState.competitions.leagueTwo && gameState.competitions.leagueTwo.clubs) || LEAGUE_TWO_CLUBS_DEFINITIONS) : [];

  const playedPo = gameState && gameState.competitions && gameState.competitions.promotionPlayoff;
  if (playedPo && !playedPo.completed) {
    finishRemainingPromotionPlayoffInBackground(playedPo);
  }
  const playedPoSummary = (playedPo && playedPo.completed && playedPo.resultSummary) ? playedPo.resultSummary : null;

  let d1Rel;
  let d2Auto = p2Sorted.slice(0, 2);
  let d2Po = null;
  let d2Pro;
  if (useRelegationPlayoff) {
    // 18クラブ制: 17〜18位自動降格 + 1〜2位自動昇格 + 16位 vs 2部3位 2レグ入れ替え戦
    const d1AutoRel = p1Sorted.slice(Math.max(0, p1Sorted.length - 2));
    const d1PoClub = p1Sorted[Math.max(0, p1Sorted.length - 3)] || null;
    const d2PoClub = p2Sorted[2] || null;
    d2Po = (playedPoSummary && playedPoSummary.type === 'relegation_playoff')
      ? playedPoSummary
      : runRelegationPlayoffTwoLeg(d1PoClub, d2PoClub);
    if (d2Po && d2Po.d2Promoted && d1PoClub && d2PoClub) {
      d1Rel = [d1PoClub, ...d1AutoRel];
      d2Pro = [...d2Auto, d2PoClub];
    } else {
      d1Rel = [...d1AutoRel];
      d2Pro = [...d2Auto];
    }
  } else {
    d1Rel = p1Sorted.slice(Math.max(0, p1Sorted.length - 3));
    d2Po = (playedPoSummary && playedPoSummary.divKey === 'd2' && playedPoSummary.type !== 'relegation_playoff')
      ? playedPoSummary
      : runDivisionPromotionPlayoff(p2Sorted, 'd2', 2);
    d2Pro = [...d2Auto, (d2Po && d2Po.winner) ? d2Po.winner : p2Sorted[2]].filter(Boolean);
  }

  const d2Rel = hasD3D4 ? p2Sorted.slice(Math.max(0, p2Sorted.length - 3)) : [];
  const d3Auto = hasD3D4 ? p3Sorted.slice(0, 2) : [];
  const d3Po = hasD3D4
    ? ((playedPoSummary && playedPoSummary.divKey === 'd3') ? playedPoSummary : runDivisionPromotionPlayoff(p3Sorted, 'd3', 2))
    : null;
  const d3Pro = hasD3D4 ? [...d3Auto, (d3Po && d3Po.winner) ? d3Po.winner : p3Sorted[2]].filter(Boolean) : [];

  const d3Rel = hasD3D4 ? p3Sorted.slice(Math.max(0, p3Sorted.length - 4)) : [];
  const d4Auto = hasD3D4 ? p4Sorted.slice(0, 3) : [];
  const d4Po = hasD3D4
    ? ((playedPoSummary && playedPoSummary.divKey === 'd4') ? playedPoSummary : runDivisionPromotionPlayoff(p4Sorted, 'd4', 3))
    : null;
  const d4Pro = hasD3D4 ? [...d4Auto, (d4Po && d4Po.winner) ? d4Po.winner : p4Sorted[3]].filter(Boolean) : [];

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : gameState.clubs.find(c => c && c.isPlayer);
  const playerFromDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';
  let playerToDiv = playerFromDiv;
  let isPlayerRelegated = false;
  let isPlayerPromoted = false;

  if (playerClub) {
    if (d1Rel.some(c => c.id === playerClub.id)) { isPlayerRelegated = true; playerToDiv = 'd2'; }
    else if (d2Rel.some(c => c.id === playerClub.id)) { isPlayerRelegated = true; playerToDiv = 'd3'; }
    else if (d3Rel.some(c => c.id === playerClub.id)) { isPlayerRelegated = true; playerToDiv = 'd4'; }
    else if (d2Pro.some(c => c.id === playerClub.id)) { isPlayerPromoted = true; playerToDiv = 'd1'; }
    else if (d3Pro.some(c => c.id === playerClub.id)) { isPlayerPromoted = true; playerToDiv = 'd2'; }
    else if (d4Pro.some(c => c.id === playerClub.id)) { isPlayerPromoted = true; playerToDiv = 'd3'; }
  }

  const transitions = {
    d1_d2: {
      relegated: d1Rel.map(c => c.name),
      promoted: d2Pro.map(c => c.name),
      relegatedIds: d1Rel.map(c => c.id),
      promotedIds: d2Pro.map(c => c.id),
      autoPromotedNames: d2Auto.map(c => c.name),
      playoffWinnerId: d2Po && d2Po.winner ? d2Po.winner.id : null,
      playoffWinnerName: d2Po && d2Po.winner ? d2Po.winner.name : null
    },
    d2_d3: {
      relegated: d2Rel.map(c => c.name),
      promoted: d3Pro.map(c => c.name),
      relegatedIds: d2Rel.map(c => c.id),
      promotedIds: d3Pro.map(c => c.id),
      autoPromotedNames: d3Auto.map(c => c.name),
      playoffWinnerId: d3Po && d3Po.winner ? d3Po.winner.id : null,
      playoffWinnerName: d3Po && d3Po.winner ? d3Po.winner.name : null
    },
    d3_d4: {
      relegated: d3Rel.map(c => c.name),
      promoted: d4Pro.map(c => c.name),
      relegatedIds: d3Rel.map(c => c.id),
      promotedIds: d4Pro.map(c => c.id),
      autoPromotedNames: d4Auto.map(c => c.name),
      playoffWinnerId: d4Po && d4Po.winner ? d4Po.winner.id : null,
      playoffWinnerName: d4Po && d4Po.winner ? d4Po.winner.name : null
    }
  };

  // 互換用トップレベルフィールド（プレイヤーが関わる境界、またはD1<->D2）
  const primaryPair = (playerFromDiv === 'd4' || playerToDiv === 'd4')
    ? transitions.d3_d4
    : ((playerFromDiv === 'd3' && playerToDiv !== 'd4') || (playerFromDiv === 'd2' && playerToDiv === 'd3')
      ? transitions.d2_d3
      : transitions.d1_d2);

  const result = {
    relegated: primaryPair.relegated,
    promoted: primaryPair.promoted,
    relegatedIds: primaryPair.relegatedIds,
    promotedIds: primaryPair.promotedIds,
    isPlayerRelegated,
    isPlayerPromoted,
    playerFromDiv,
    playerToDiv,
    transitions,
    playoffs: { d2: d2Po, d3: d3Po, d4: d4Po }
  };

  if (typeof evaluateForeignLeaguesPromotionAndRelegation === 'function') {
    evaluateForeignLeaguesPromotionAndRelegation();
  }
  gameState.lastPromotionRelegation = result;
  return result;
}

// 昇降格処理（新シーズン開幕時にD1〜D4全ディビジョンのクラブ入れ替えを実行）
function processPromotionAndRelegation() {
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const countryCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
  const hasD3D4 = activeCC === 'ENG';
  const useRelegationPlayoff = Boolean(countryCfg && countryCfg.relegationPlayoff);
  const fallbackSwapCount = useRelegationPlayoff ? 2 : 3;
  const p1Sorted = typeof getSortedStandings === 'function' ? getSortedStandings() : sortDivStandingsList(gameState.clubs);
  const defaultD2Defs = getCountryD2Definitions(activeCC);
  const p2Sorted = sortDivStandingsList((gameState.competitions && gameState.competitions.championship && gameState.competitions.championship.clubs) || defaultD2Defs);
  const p3Sorted = hasD3D4 ? sortDivStandingsList((gameState.competitions && gameState.competitions.leagueOne && gameState.competitions.leagueOne.clubs) || LEAGUE_ONE_CLUBS_DEFINITIONS) : [];
  const p4Sorted = hasD3D4 ? sortDivStandingsList((gameState.competitions && gameState.competitions.leagueTwo && gameState.competitions.leagueTwo.clubs) || LEAGUE_TWO_CLUBS_DEFINITIONS) : [];

  const savedRel = gameState.lastPromotionRelegation;
  const tr = savedRel && savedRel.transitions ? savedRel.transitions : null;

  const pickByIds = (sortedList, ids, fallbackSlice) => {
    if (Array.isArray(ids) && ids.length > 0) {
      const matched = sortedList.filter(c => ids.includes(c.id));
      if (matched.length === ids.length) return matched;
    }
    return fallbackSlice;
  };

  const d1Rel = pickByIds(p1Sorted, tr && tr.d1_d2 && tr.d1_d2.relegatedIds, p1Sorted.slice(Math.max(0, p1Sorted.length - fallbackSwapCount)));
  const d2Pro = pickByIds(p2Sorted, tr && tr.d1_d2 && tr.d1_d2.promotedIds, p2Sorted.slice(0, fallbackSwapCount));
  const d2Rel = hasD3D4 ? pickByIds(p2Sorted, tr && tr.d2_d3 && tr.d2_d3.relegatedIds, p2Sorted.slice(Math.max(0, p2Sorted.length - 3))) : [];
  const d3Pro = hasD3D4 ? pickByIds(p3Sorted, tr && tr.d2_d3 && tr.d2_d3.promotedIds, p3Sorted.slice(0, 3)) : [];
  const d3Rel = hasD3D4 ? pickByIds(p3Sorted, tr && tr.d3_d4 && tr.d3_d4.relegatedIds, p3Sorted.slice(Math.max(0, p3Sorted.length - 4))) : [];
  const d4Pro = hasD3D4 ? pickByIds(p4Sorted, tr && tr.d3_d4 && tr.d3_d4.promotedIds, p4Sorted.slice(0, 4)) : [];

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : gameState.clubs.find(c => c && c.isPlayer);
  const playerFromDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';

  const d1RelIds = new Set(d1Rel.map(c => c.id));
  const d2ProIds = new Set(d2Pro.map(c => c.id));
  const d2RelIds = new Set(d2Rel.map(c => c.id));
  const d3ProIds = new Set(d3Pro.map(c => c.id));
  const d3RelIds = new Set(d3Rel.map(c => c.id));
  const d4ProIds = new Set(d4Pro.map(c => c.id));

  const newP1Clubs = [...p1Sorted.filter(c => !d1RelIds.has(c.id)), ...d2Pro];
  const newP2Clubs = [...p2Sorted.filter(c => !d2ProIds.has(c.id) && !d2RelIds.has(c.id)), ...d1Rel, ...d3Pro];
  const newP3Clubs = [...p3Sorted.filter(c => !d3ProIds.has(c.id) && !d3RelIds.has(c.id)), ...d2Rel, ...d4Pro];
  const newP4Clubs = [...p4Sorted.filter(c => !d4ProIds.has(c.id)), ...d3Rel];

  newP1Clubs.forEach(c => { c.division = 'd1'; });
  newP2Clubs.forEach(c => { c.division = 'd2'; });
  newP3Clubs.forEach(c => { c.division = 'd3'; });
  newP4Clubs.forEach(c => { c.division = 'd4'; });

  const configurePromoted = (clubs, divKey, targetRank, targetLabel) => {
    clubs.forEach(pc => {
      pc.division = divKey;
      pc.tier = 'PROMOTED';
      pc.targetRank = targetRank;
      pc.targetLabel = targetLabel;
      if (pc.isPlayer) {
        pc.mustPromoteImmediate = false;
        pc._relegationGraceUsed = false;
      }
    });
  };
  const configureRelegated = (clubs, divKey, targetRank, targetLabel, immediateFlag = false) => {
    clubs.forEach(rc => {
      rc.division = divKey;
      rc.tier = 'RELEGATED';
      rc.targetRank = targetRank;
      rc.targetLabel = targetLabel;
      if (rc.isPlayer) {
        rc.mustPromoteImmediate = immediateFlag;
      }
    });
  };

  const d1StayTarget = useRelegationPlayoff ? 15 : 17;
  configurePromoted(d2Pro, 'd1', d1StayTarget, `${d1StayTarget}位以内（残留）`);
  configurePromoted(d3Pro, 'd2', 21, '21位以内（D2残留）');
  configurePromoted(d4Pro, 'd3', 20, '20位以内（D3残留）');

  configureRelegated(d1Rel, 'd2', 2, '2位以内（1年でのD1昇格）', true);
  configureRelegated(d2Rel, 'd3', 2, '2位以内（D2昇格）', false);
  configureRelegated(d3Rel, 'd4', 3, '3位以内（D3昇格）', false);

  let playerToDiv = 'd1';
  if (newP2Clubs.some(c => c.isPlayer)) playerToDiv = 'd2';
  else if (newP3Clubs.some(c => c.isPlayer)) playerToDiv = 'd3';
  else if (newP4Clubs.some(c => c.isPlayer)) playerToDiv = 'd4';

  gameState.playerDivision = playerToDiv;
  gameState.selectedLeagueDivision = playerToDiv;

  // D1およびプレイヤー所属ディビジョンは必ずフルロスター化
  newP1Clubs.forEach(c => ensurePlayableClubStructure(c, 'd1'));
  if (playerToDiv === 'd2' || playerToDiv === 'd1') {
    newP2Clubs.forEach(c => ensurePlayableClubStructure(c, 'd2'));
  }
  if (playerToDiv === 'd3') {
    newP3Clubs.forEach(c => ensurePlayableClubStructure(c, 'd3'));
  }
  if (playerToDiv === 'd4') {
    newP4Clubs.forEach(c => ensurePlayableClubStructure(c, 'd4'));
  }

  gameState.clubs = newP1Clubs;
  if (!gameState.competitions) gameState.competitions = {};

  const syncComp = (compKey, name, shortName, clubsList) => {
    if (!gameState.competitions[compKey]) {
      gameState.competitions[compKey] = {
        name,
        shortName,
        currentWeek: 0,
        clubs: clubsList,
        schedule: typeof generateSeasonSchedule === 'function' ? generateSeasonSchedule(clubsList) : []
      };
    } else {
      gameState.competitions[compKey].clubs = clubsList;
      gameState.competitions[compKey].currentWeek = 0;
      if (typeof generateSeasonSchedule === 'function') {
        gameState.competitions[compKey].schedule = generateSeasonSchedule(clubsList);
      }
    }
  };
  if (activeCC !== 'ENG') {
    const cName = countryCfg ? countryCfg.name : activeCC;
    syncComp('championship', `${cName}・セカンドディビジョン`, `${activeCC}-D2`, newP2Clubs);
    delete gameState.competitions.leagueOne;
    delete gameState.competitions.leagueTwo;
  } else {
    syncComp('championship', 'イングランド・セカンドディビジョン', 'ENG-D2', newP2Clubs);
    syncComp('leagueOne', 'イングランド・サードディビジョン', 'ENG-D3', newP3Clubs);
    syncComp('leagueTwo', 'イングランド・フォースディビジョン', 'ENG-D4', newP4Clubs);
  }

  const isPlayerRelegated = Boolean(playerClub && (d1RelIds.has(playerClub.id) || d2RelIds.has(playerClub.id) || d3RelIds.has(playerClub.id)));
  const isPlayerPromoted = Boolean(playerClub && (d2ProIds.has(playerClub.id) || d3ProIds.has(playerClub.id) || d4ProIds.has(playerClub.id)));

  const transitions = {
    d1_d2: { relegated: d1Rel.map(c => c.name), promoted: d2Pro.map(c => c.name), relegatedIds: d1Rel.map(c => c.id), promotedIds: d2Pro.map(c => c.id) },
    d2_d3: { relegated: d2Rel.map(c => c.name), promoted: d3Pro.map(c => c.name), relegatedIds: d2Rel.map(c => c.id), promotedIds: d3Pro.map(c => c.id) },
    d3_d4: { relegated: d3Rel.map(c => c.name), promoted: d4Pro.map(c => c.name), relegatedIds: d3Rel.map(c => c.id), promotedIds: d4Pro.map(c => c.id) }
  };
  const primaryPair = (playerFromDiv === 'd4' || playerToDiv === 'd4')
    ? transitions.d3_d4
    : ((playerFromDiv === 'd3' && playerToDiv !== 'd4') || (playerFromDiv === 'd2' && playerToDiv === 'd3')
      ? transitions.d2_d3
      : transitions.d1_d2);

  const result = {
    relegated: primaryPair.relegated,
    promoted: primaryPair.promoted,
    relegatedIds: primaryPair.relegatedIds,
    promotedIds: primaryPair.promotedIds,
    isPlayerRelegated,
    isPlayerPromoted,
    playerFromDiv,
    playerToDiv,
    transitions
  };

  if (typeof processForeignLeaguesPromotionAndRelegation === 'function') {
    processForeignLeaguesPromotionAndRelegation();
  }
  if (typeof evaluateForeignLeaguesPromotionAndRelegation === 'function') {
    evaluateForeignLeaguesPromotionAndRelegation();
  }
  gameState.lastPromotionRelegation = result;
  return result;
}

// ==========================================
// 6. UI描画ヘルパー
// ==========================================

// セカンドディビジョン（D2）順位表
function renderChampionshipStandingsHtml() {
  const comp = gameState.competitions && gameState.competitions.championship;
  const d1CodeTxt = typeof getDivisionCode === 'function' ? getDivisionCode('d1') : 'ENG-D1';
  const d2CodeTxt = typeof getDivisionCode === 'function' ? getDivisionCode('d2') : 'ENG-D2';
  const d3CodeTxt = typeof getDivisionCode === 'function' ? getDivisionCode('d3') : 'ENG-D3';
  if (!comp || !comp.clubs) return `<p class="empty-state">セカンドディビジョン（${d2CodeTxt}）データがありません</p>`;

  const d2Meta = typeof getDivisionMeta === 'function' ? getDivisionMeta('d2') : null;
  const isRelPoD2 = Boolean(d2Meta && d2Meta.relegationPlayoff);
  const autoPromoCount = (d2Meta && d2Meta.autoPromoteCount) ? d2Meta.autoPromoteCount : 2;
  const poTeamsCount = (d2Meta && d2Meta.playoffTeamsCount) ? d2Meta.playoffTeamsCount : (isRelPoD2 ? 1 : 6);
  const poEndRank = (d2Meta && d2Meta.playoffEndRank) ? d2Meta.playoffEndRank : (autoPromoCount + poTeamsCount);
  const relCount = (d2Meta && typeof d2Meta.relegateCount === 'number') ? d2Meta.relegateCount : 0;

  const sorted = [...comp.clubs].sort((a, b) => (b.pts||0) - (a.pts||0) || (b.gd||0) - (a.gd||0) || (b.gf||0) - (a.gf||0));
  const totalClubs = sorted.length || (d2Meta && d2Meta.clubCount) || 24;
  const relStartRank = relCount > 0 ? (totalClubs + 1 - relCount) : (totalClubs + 1);

  let html = `
    <table class="data-table standings-table">
      <thead>
        <tr>
          <th class="col-rank"><span class="th-pc">順位</span><span class="th-mob">#</span></th>
          <th class="col-team"><span class="th-pc">クラブ名</span><span class="th-mob">チーム</span></th>
          <th class="col-num col-played">試合</th>
          <th class="col-num col-won">勝</th>
          <th class="col-num col-drawn">分</th>
          <th class="col-num col-lost"><span class="th-pc">敗</span><span class="th-mob">負</span></th>
          <th class="col-num col-gf"><span class="th-pc">得点</span><span class="th-mob">+/-</span></th>
          <th class="col-num col-ga">失点</th>
          <th class="col-num col-gd"><span class="th-pc">得失点</span><span class="th-mob">差</span></th>
          <th class="col-pts"><span class="th-pc">勝点</span><span class="th-mob">点</span></th>
        </tr>
      </thead>
      <tbody>
  `;

  sorted.forEach((c, idx) => {
    const rank = idx + 1;
    const rankBadgeClass = rank === 1 ? 'rank-badge rank-1' : 'rank-badge';
    const gdSign = c.gd > 0 ? `+${c.gd}` : `${c.gd || 0}`;
    const emblemSvg = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(c, 20, 'standings-emblem') : '';
    const zoneClass = [
      c.isPlayer ? 'row-player-club' : '',
      rank <= autoPromoCount
        ? 'zone-ucl'
        : (rank <= poEndRank ? 'zone-uel' : (relCount > 0 && rank >= relStartRank ? 'zone-rel' : ''))
    ].filter(Boolean).join(' ');

    html += `
      <tr class="${zoneClass}">
        <td class="col-rank"><span class="${rankBadgeClass}">${rank}</span></td>
        <td class="col-team"><span class="team-cell-wrap club-link-trigger" data-open-club-id="${c.id}" data-open-club-name="${c.name}">${emblemSvg}<span class="team-name-text">${c.name}</span></span></td>
        <td class="col-num col-played">${c.played || 0}</td>
        <td class="col-num col-won">${c.won || 0}</td>
        <td class="col-num col-drawn">${c.drawn || 0}</td>
        <td class="col-num col-lost">${c.lost || 0}</td>
        <td class="col-num col-gf"><span class="td-pc">${c.gf || 0}</span><span class="td-mob">${c.gf || 0}-${c.ga || 0}</span></td>
        <td class="col-num col-ga">${c.ga || 0}</td>
        <td class="col-num col-gd">${gdSign}</td>
        <td class="col-pts">${c.pts || 0}</td>
      </tr>
    `;
  });

  const poLegendText = isRelPoD2
    ? `3位: 昇格入れ替え戦（vs ${d1CodeTxt} 16位・2レグ）`
    : `${autoPromoCount + 1}-${poEndRank}位: 昇格プレーオフ圏（${poTeamsCount === 6 ? '6チームPO・勝者1枠' : '4チームPO・勝者1枠'}）`;
  const relLegendHtml = relCount > 0
    ? `<div class="legend-item"><span class="legend-color-box zone-rel-bg"></span><span class="legend-text">${relStartRank}-${totalClubs}位: ${d3CodeTxt} 降格圏</span></div>`
    : '';

  html += `
      </tbody>
    </table>
    <div class="standings-legend">
      <div class="legend-item"><span class="legend-color-box zone-ucl-bg"></span><span class="legend-text">1-${autoPromoCount}位: ファーストディビジョン（${d1CodeTxt}）自動昇格</span></div>
      <div class="legend-item"><span class="legend-color-box zone-uel-bg"></span><span class="legend-text">${poLegendText}</span></div>
      ${relLegendHtml}
    </div>
  `;
  return html;
}

// 欧州コンペ：全36チーム スイス方式総合順位表描画（1〜8位緑、9〜24位黄、25〜36位赤の左端ライン統一、文字表示削除、下部注釈付き）
function renderEuroLeaguePhaseStandingsHtml(compKey) {
  const comp = gameState.competitions && gameState.competitions[compKey];
  if (!comp || !comp.participants) return '<p class="empty-state">欧州コンペデータがありません</p>';

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  const sorted = [...comp.participants].sort((a, b) => (b.pts||0) - (a.pts||0) || (b.gd||0) - (a.gd||0) || (b.gf||0) - (a.gf||0));

  let html = `
    <div class="table-wrapper">
      <table class="data-table standings-table euro-standings-table">
        <thead>
          <tr>
            <th class="col-rank"><span class="th-pc">順位</span><span class="th-mob">#</span></th>
            <th class="col-team"><span class="th-pc">クラブ名</span><span class="th-mob">チーム</span></th>
            <th class="col-num col-played">試合</th>
            <th class="col-num col-won">勝</th>
            <th class="col-num col-drawn">分</th>
            <th class="col-num col-lost"><span class="th-pc">敗</span><span class="th-mob">負</span></th>
            <th class="col-num col-gf"><span class="th-pc">得点</span><span class="th-mob">+/-</span></th>
            <th class="col-num col-ga">失点</th>
            <th class="col-num col-gd"><span class="th-pc">得失点</span><span class="th-mob">差</span></th>
            <th class="col-pts"><span class="th-pc">勝点</span><span class="th-mob">点</span></th>
          </tr>
        </thead>
        <tbody>
  `;

  sorted.forEach((c, idx) => {
    const rank = idx + 1;
    const rankBadgeClass = rank === 1 ? 'rank-badge rank-1' : 'rank-badge';
    const gdSign = c.gd > 0 ? `+${c.gd}` : `${c.gd || 0}`;
    const emblemSvg = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(c, 20, 'standings-emblem') : '';

    let zoneClass = '';
    if (rank <= 8) {
      zoneClass = 'zone-ucl zone-direct-r16';
    } else if (rank <= 24) {
      zoneClass = 'zone-uel zone-playoff';
    } else {
      zoneClass = 'zone-rel zone-eliminated';
    }

    const isPlayer = Boolean((playerClub && c.id === playerClub.id) || c.isPlayer);
    const rowClass = [isPlayer ? 'row-player-club' : '', zoneClass].filter(Boolean).join(' ');

    html += `
      <tr class="${rowClass}">
        <td class="col-rank"><span class="${rankBadgeClass}">${rank}</span></td>
        <td class="col-team"><span class="team-cell-wrap club-link-trigger" data-open-club-id="${c.id}" data-open-club-name="${c.name}">${emblemSvg}<span class="team-name-text">${c.name}</span></span></td>
        <td class="col-num col-played">${c.played || 0}</td>
        <td class="col-num col-won">${c.won || 0}</td>
        <td class="col-num col-drawn">${c.drawn || 0}</td>
        <td class="col-num col-lost">${c.lost || 0}</td>
        <td class="col-num col-gf"><span class="td-pc">${c.gf || 0}</span><span class="td-mob">${c.gf || 0}-${c.ga || 0}</span></td>
        <td class="col-num col-ga">${c.ga || 0}</td>
        <td class="col-num col-gd">${gdSign}</td>
        <td class="col-pts">${c.pts || 0}</td>
      </tr>
    `;
  });

  html += `
        </tbody>
      </table>
    </div>
    <div class="standings-legend">
      <div class="legend-item"><span class="legend-color-box zone-ucl-bg"></span><span class="legend-text">1-8位: ラウンド16直行</span></div>
      <div class="legend-item"><span class="legend-color-box zone-uel-bg"></span><span class="legend-text">9-24位: 決勝トーナメント進出プレーオフ</span></div>
      <div class="legend-item"><span class="legend-color-box zone-rel-bg"></span><span class="legend-text">25-36位: 敗退</span></div>
    </div>
  `;
  return html;
}

// 欧州コンペ：対戦日程・結果リストの描画（MD1〜MD8・POタブ切替で選択ラウンドのみ表示）
function renderEuroScheduleListHtml(compKey) {
  const comp = gameState.competitions && gameState.competitions[compKey];
  if (!comp || !comp.leagueSchedule) return '<p class="empty-state">対戦日程データがありません</p>';

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  const schedule = Array.isArray(comp.leagueSchedule) ? comp.leagueSchedule : [];
  const poList = Array.isArray(comp.playoffs) ? comp.playoffs : [];
  const totalMds = schedule.length > 0 ? schedule.length : (comp.leagueMatchCount || (comp.shortCode === 'ECS' ? 6 : 8));
  const keys = [...Array.from({ length: totalMds }, (_, i) => `MD${i + 1}`), 'PO'];

  const getMatchesForKey = (rk) => {
    if (rk === 'PO') return poList;
    const mdIdx = Number(String(rk).replace('MD', '')) - 1;
    return Array.isArray(schedule[mdIdx]) ? schedule[mdIdx] : [];
  };

  const allMdPlayed = schedule.length > 0 && schedule.every(arr => Array.isArray(arr) && arr.length > 0 && arr.every(m => m.played));
  let latestKey = `MD${totalMds}`;
  if (comp.phase === 'PLAYOFF' || (allMdPlayed && poList.length > 0)) {
    latestKey = 'PO';
  } else {
    const firstPendingIdx = schedule.findIndex(arr => !Array.isArray(arr) || arr.length === 0 || !arr.every(m => m.played));
    if (firstPendingIdx >= 0) {
      latestKey = `MD${firstPendingIdx + 1}`;
    } else if (poList.length > 0) {
      latestKey = 'PO';
    }
  }

  const selState = gameState.selectedEuroScheduleRound && gameState.selectedEuroScheduleRound[compKey];
  let activeKey = latestKey;
  if (selState && keys.includes(selState.roundKey) && selState.latestAtSelection === latestKey) {
    activeKey = selState.roundKey;
  }

  let html = `<div class="euro-schedule-list-wrapper" data-comp-key="${compKey}" data-latest-round="${latestKey}">`;

  html += `<div class="euro-schedule-tabs" role="tablist" aria-label="欧州日程切替">`;
  keys.forEach(rk => {
    const rMatches = getMatchesForKey(rk);
    const hasMatches = rMatches.length > 0;
    const isAllPlayed = hasMatches && rMatches.every(m => m.played);
    const isCurrent = hasMatches && !isAllPlayed;
    const isActive = rk === activeKey;
    const stateClass = !hasMatches ? 'is-upcoming' : (isAllPlayed ? 'is-done' : 'is-current');
    const dotHtml = isCurrent ? `<span class="cup-round-dot" aria-hidden="true"></span>` : '';
    html += `<button type="button" class="euro-schedule-tab-btn mono ${stateClass} ${isActive ? 'active' : ''}" data-euro-sched-round="${rk}" data-comp-key="${compKey}" role="tab" aria-selected="${isActive ? 'true' : 'false'}">${dotHtml}<span>${rk}</span></button>`;
  });
  html += `</div>`;

  const activeMatches = getMatchesForKey(activeKey);
  const activeAllPlayed = activeMatches.length > 0 && activeMatches.every(m => m.played);
  const isPo = activeKey === 'PO';
  const metaTitle = isPo ? '決勝トーナメント進出プレーオフ（9-24位）' : `MATCHDAY ${activeKey.replace('MD', '')}`;
  const metaStatus = activeMatches.length === 0
    ? (isPo ? 'リーグフェーズ終了後に決定' : '日程未定')
    : `${activeMatches.length}試合　${activeAllPlayed ? '完了' : '進行中'}`;

  html += `
    <div class="cup-round-meta">
      <span class="cup-round-meta-title mono">${metaTitle}</span>
      <span class="cup-round-meta-status mono ${activeMatches.length > 0 && !activeAllPlayed ? 'is-live' : ''}">${metaStatus}</span>
    </div>
  `;

  if (activeMatches.length === 0) {
    html += `<div class="bracket-match-placeholder mono">${isPo ? 'リーグフェーズ終了後に決定' : '対戦日程データがありません'}</div>`;
  } else if (isPo) {
    html += `<div class="cup-round-matches-grid">`;
    activeMatches.forEach(m => {
      const hEmb = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(m.homeClub, 18) : '';
      const aEmb = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(m.awayClub, 18) : '';
      const isHP = isEuroTreePlayerClub(m.homeClub, playerClub, m.homeId);
      const isAP = isEuroTreePlayerClub(m.awayClub, playerClub, m.awayId);
      const hWin = m.played && m.winnerId === m.homeId ? 'match-winner' : '';
      const aWin = m.played && m.winnerId === m.awayId ? 'match-winner' : '';
      const hLose = m.played && m.winnerId && m.winnerId !== m.homeId ? 'match-loser' : '';
      const aLose = m.played && m.winnerId && m.winnerId !== m.awayId ? 'match-loser' : '';
      const hScore = m.played
        ? formatEuroTreeScore(m.homeScore, m.pkHome)
        : (m.isTwoLeg && m.leg1 && m.leg1.played ? `${m.leg1.homeScore}` : '-');
      const aScore = m.played
        ? formatEuroTreeScore(m.awayScore, m.pkAway)
        : (m.isTwoLeg && m.leg1 && m.leg1.played ? `${m.leg1.awayScore}` : '-');
      const legSubHtml = buildBracketMatchSublineHtml(m);
      html += `
        <div class="bracket-match-card ${m.played ? 'played' : 'upcoming'} ${(isHP || isAP) ? 'is-player-match' : ''}">
          <div class="bracket-team-row ${hWin} ${hLose} ${isHP ? 'is-player-team' : ''}">
            <div class="bracket-team-info">${hEmb}<span class="bracket-team-name">${m.homeClub ? m.homeClub.name : 'TBD'}</span></div>
            <span class="bracket-team-score mono">${hScore}</span>
          </div>
          <div class="bracket-team-row ${aWin} ${aLose} ${isAP ? 'is-player-team' : ''}">
            <div class="bracket-team-info">${aEmb}<span class="bracket-team-name">${m.awayClub ? m.awayClub.name : 'TBD'}</span></div>
            <span class="bracket-team-score mono">${aScore}</span>
          </div>
          ${legSubHtml}
        </div>
      `;
    });
    html += `</div>`;
  } else {
    html += `<div class="euro-schedule-matches-grid">`;
    activeMatches.forEach(m => {
      const isHomePlayer = Boolean(playerClub && m.homeId === playerClub.id) || Boolean(m.homeClub && m.homeClub.isPlayer);
      const isAwayPlayer = Boolean(playerClub && m.awayId === playerClub.id) || Boolean(m.awayClub && m.awayClub.isPlayer);
      const isMyMatch = isHomePlayer || isAwayPlayer;
      const homeEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(m.homeClub, 16) : '';
      const awayEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(m.awayClub, 16) : '';
      const scoreText = m.played ? `${m.homeScore} - ${m.awayScore}` : 'VS';
      const homeCode = typeof getClubShortCode === 'function' ? getClubShortCode(m.homeClub) : ((m.homeClub && m.homeClub.shortName) || 'HOM');
      const awayCode = typeof getClubShortCode === 'function' ? getClubShortCode(m.awayClub) : ((m.awayClub && m.awayClub.shortName) || 'AWY');

      html += `
        <div class="euro-match-tile ${isMyMatch ? 'my-match is-player-match' : ''} ${m.played ? 'played' : ''}">
          <div class="euro-tile-team home ${isHomePlayer ? 'is-player-team' : ''}">
            ${homeEmblem}
            <span class="mono">${homeCode}</span>
          </div>
          <span class="euro-tile-score mono ${m.played ? 'score-played' : ''}">${scoreText}</span>
          <div class="euro-tile-team away ${isAwayPlayer ? 'is-player-team' : ''}">
            ${awayEmblem}
            <span class="mono">${awayCode}</span>
          </div>
        </div>
      `;
    });
    html += `</div>`;
  }

  html += `</div>`;
  return html;
}

function getCupRoundMatches(comp, rk) {
  if (!comp) return [];
  if (rk === 'PO') return Array.isArray(comp.playoffs) ? comp.playoffs : [];
  return (comp.rounds && Array.isArray(comp.rounds[rk])) ? comp.rounds[rk] : [];
}

function isEuroTreePlayerClub(club, playerClub, idOverride = null) {
  const targetId = idOverride || (club && club.id);
  return Boolean(
    (playerClub && targetId && targetId === playerClub.id) ||
    (club && club.isPlayer)
  );
}

function formatEuroTreeScore(score, pk) {
  if (score == null) return '-';
  return pk != null ? `${score}(${pk})` : `${score}`;
}

function buildBracketMatchSublineHtml(m) {
  if (!m) return '';
  const parts = [];
  if (m.isTwoLeg) {
    if (m.leg1 && m.leg1.played) {
      parts.push(`第1戦 ${m.leg1.homeScore}-${m.leg1.awayScore}`);
    }
    if (m.leg2 && m.leg2.played) {
      // leg2は awayClub がホームなので homeClub(1stH) - awayClub(1stA) 順へ揃えて表記
      parts.push(`第2戦 ${m.leg2.awayScore}-${m.leg2.homeScore}`);
    } else if (m.leg1 && m.leg1.played && !m.played) {
      parts.push('第2戦前');
    }
  }
  if (parts.length === 0) return '';
  return `<div class="bracket-match-subline mono">${parts.join('　')}</div>`;
}

// 欧州コンペ：左右対称・組み合わせ固定トーナメント表描画
function renderEuroSymmetricalBracketHtml(compKey) {
  const comp = gameState.competitions && gameState.competitions[compKey];
  if (!comp || !comp.rounds) return '<p class="empty-state">大会データがありません</p>';

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  const r16List = Array.isArray(comp.rounds.R16) ? comp.rounds.R16 : [];
  const qfList = Array.isArray(comp.rounds.QF) ? comp.rounds.QF : [];
  const sfList = Array.isArray(comp.rounds.SF) ? comp.rounds.SF : [];
  const finalList = Array.isArray(comp.rounds.FINAL) ? comp.rounds.FINAL : [];
  const poList = Array.isArray(comp.playoffs) ? comp.playoffs : [];
  const top8 = Array.isArray(comp.top8Direct) ? comp.top8Direct : [];

  const getMatchWinner = (m) => {
    if (!m || !m.played) return null;
    return m.winnerClub || (m.winnerId === m.homeId ? m.homeClub : m.awayClub) || null;
  };
  const findPlayerMatchSide = (m, idx, arr) => {
    if (!m) return null;
    if (m.played) {
      const w = getMatchWinner(m);
      return {
        home: m.homeClub || null,
        away: m.awayClub || null,
        homeScore: formatEuroTreeScore(m.homeScore, m.pkHome),
        awayScore: formatEuroTreeScore(m.awayScore, m.pkAway),
        winnerSide: m.winnerId === m.homeId ? 'home' : (m.winnerId === m.awayId ? 'away' : null),
        winnerClub: w,
        played: true
      };
    }
    if (m.isTwoLeg && m.leg1 && m.leg1.played) {
      return {
        home: m.homeClub || null,
        away: m.awayClub || null,
        homeScore: `${m.leg1.homeScore}*`,
        awayScore: `${m.leg1.awayScore}*`,
        winnerSide: null,
        winnerClub: null,
        played: false
      };
    }
    return {
      home: m.homeClub || null,
      away: m.awayClub || null,
      homeScore: null,
      awayScore: null,
      winnerSide: null,
      winnerClub: null,
      played: false
    };
  };

  // 左右4試合分のR16スロット解決（R16未生成時はtop8シード枠をプレビュー）
  const r16SeedIdx = [0, 7, 3, 4, 1, 6, 2, 5];
  const r16Slots = [];
  for (let i = 0; i < 8; i++) {
    if (r16List[i]) {
      r16Slots.push(findPlayerMatchSide(r16List[i], i, r16List));
    } else if (top8.length === 8) {
      r16Slots.push({
        home: top8[r16SeedIdx[i]] || null,
        away: null,
        awayPlaceholder: 'PO勝者',
        homeScore: null,
        awayScore: null,
        winnerSide: null,
        winnerClub: null,
        played: false
      });
    } else {
      r16Slots.push({
        home: null,
        away: null,
        homePlaceholder: '未定',
        awayPlaceholder: '未定',
        homeScore: null,
        awayScore: null,
        winnerSide: null,
        winnerClub: null,
        played: false
      });
    }
  }

  // QF 4試合分（未生成時はR16勝者をプレビュー）
  const qfSlots = [];
  for (let i = 0; i < 4; i++) {
    if (qfList[i]) {
      qfSlots.push(findPlayerMatchSide(qfList[i], i, qfList));
    } else {
      qfSlots.push({
        home: r16Slots[i * 2].winnerClub || null,
        away: r16Slots[i * 2 + 1].winnerClub || null,
        homePlaceholder: '未定',
        awayPlaceholder: '未定',
        homeScore: null,
        awayScore: null,
        winnerSide: null,
        winnerClub: null,
        played: false
      });
    }
  }

  // SF 2試合分（未生成時はQF勝者をプレビュー）
  const sfSlots = [];
  for (let i = 0; i < 2; i++) {
    if (sfList[i]) {
      sfSlots.push(findPlayerMatchSide(sfList[i], i, sfList));
    } else {
      sfSlots.push({
        home: qfSlots[i * 2].winnerClub || null,
        away: qfSlots[i * 2 + 1].winnerClub || null,
        homePlaceholder: '未定',
        awayPlaceholder: '未定',
        homeScore: null,
        awayScore: null,
        winnerSide: null,
        winnerClub: null,
        played: false
      });
    }
  }

  // FINAL 1試合分（未生成時はSF勝者をプレビュー）
  const finalSlot = finalList[0]
    ? findPlayerMatchSide(finalList[0], 0, finalList)
    : {
        home: sfSlots[0].winnerClub || null,
        away: sfSlots[1].winnerClub || null,
        homePlaceholder: '左山勝者',
        awayPlaceholder: '右山勝者',
        homeScore: null,
        awayScore: null,
        winnerSide: null,
        winnerClub: null,
        played: false
      };

  const championClub = comp.winner || finalSlot.winnerClub || null;
  const isChampionPlayer = championClub ? isEuroTreePlayerClub(championClub, playerClub) : false;

  // 各座標定数（1280 x 496）
  const NODE_H = 34;
  const halfH = NODE_H / 2;
  const R16_Y = [
    [61, 103],
    [173, 215],
    [285, 327],
    [397, 439]
  ];
  const QF_Y = [82, 194, 306, 418];
  const SF_Y = [138, 362];

  const COL = {
    L_R16: { x: 6, w: 152 },
    L_QF:  { x: 194, w: 148 },
    L_SF:  { x: 378, w: 144 },
    FINAL: { x: 550, w: 180 },
    R_SF:  { x: 758, w: 144 },
    R_QF:  { x: 938, w: 148 },
    R_R16: { x: 1122, w: 152 }
  };

  let nodesHtml = '';
  let svgLines = '';
  let svgTexts = '';
  let hasPlayerInTree = false;

  const escName = (str) => String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const buildClubLinkAttrs = (club) => {
    if (!club || (!club.id && !club.name)) return '';
    return ` data-open-club-id="${escName(club.id || '')}" data-open-club-name="${escName(club.name || '')}"`;
  };

  const renderNode = (x, yCenter, w, club, placeholder, opts = {}) => {
    const isPlayer = club ? isEuroTreePlayerClub(club, playerClub) : false;
    if (isPlayer) hasPlayerInTree = true;
    const cls = [
      'euro-tree-node',
      club ? 'club-link-trigger' : '',
      isPlayer ? 'is-player-team' : '',
      opts.isWinner ? 'is-winner' : '',
      opts.isLoser ? 'is-loser' : '',
      !club ? 'is-tbd' : ''
    ].filter(Boolean).join(' ');
    const emblem = club && typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(club, 16) : '';
    const labelText = club ? club.name : (placeholder || '未定');
    const topPx = Math.round(yCenter - halfH);
    const playerAttr = isPlayer ? ` data-tree-player="1" data-round-order="${opts.roundOrder || 1}"` : '';
    const clubAttr = buildClubLinkAttrs(club);
    return `<div class="${cls}" style="left:${x}px;top:${topPx}px;width:${w}px;" title="${escName(labelText)}"${playerAttr}${clubAttr}>${emblem}<span class="euro-tree-node-name">${labelText}</span></div>`;
  };

  const addBranchConnector = (xFrom, xTo, xMid, yTop, yBot, yOut, slot, isRightSide) => {
    const homeWon = slot.played && slot.winnerSide === 'home';
    const awayWon = slot.played && slot.winnerSide === 'away';
    const homePlayer = isEuroTreePlayerClub(slot.home, playerClub);
    const awayPlayer = isEuroTreePlayerClub(slot.away, playerClub);

    const strokeTop = homeWon ? (homePlayer ? '#2ecc71' : '#cbd5e1') : 'rgba(255,255,255,0.16)';
    const strokeBot = awayWon ? (awayPlayer ? '#2ecc71' : '#cbd5e1') : 'rgba(255,255,255,0.16)';
    const strokeOut = slot.played
      ? ((homeWon && homePlayer) || (awayWon && awayPlayer) ? '#2ecc71' : '#cbd5e1')
      : 'rgba(255,255,255,0.16)';
    const wTop = homeWon ? (homePlayer ? 2.5 : 2.1) : 1.4;
    const wBot = awayWon ? (awayPlayer ? 2.5 : 2.1) : 1.4;
    const wOut = slot.played ? (((homeWon && homePlayer) || (awayWon && awayPlayer)) ? 2.5 : 2.1) : 1.4;

    // 敗者パスを先に描き、勝者・自チームパスを上書き描画して交点でも視認性を保つ
    const drawTop = `<path d="M${xFrom},${yTop} L${xMid},${yTop} L${xMid},${yOut}" fill="none" stroke="${strokeTop}" stroke-width="${wTop}" stroke-linejoin="miter"/>`;
    const drawBot = `<path d="M${xFrom},${yBot} L${xMid},${yBot} L${xMid},${yOut}" fill="none" stroke="${strokeBot}" stroke-width="${wBot}" stroke-linejoin="miter"/>`;
    const drawOut = `<path d="M${xMid},${yOut} L${xTo},${yOut}" fill="none" stroke="${strokeOut}" stroke-width="${wOut}"/>`;

    if (awayWon) {
      svgLines += drawTop + drawBot + drawOut;
    } else {
      svgLines += drawBot + drawTop + drawOut;
    }

    if (slot.played) {
      const labelX = Math.round((xFrom + xMid) / 2);
      const topColor = homeWon ? (homePlayer ? '#2ecc71' : '#f1f5f9') : '#7d8590';
      const botColor = awayWon ? (awayPlayer ? '#2ecc71' : '#f1f5f9') : '#7d8590';
      svgTexts += `<text x="${labelX}" y="${yTop - 6}" text-anchor="middle" fill="${topColor}" font-size="10.5" font-weight="${homeWon ? '700' : '600'}" font-family="var(--font-mono, monospace)">${slot.homeScore}</text>`;
      svgTexts += `<text x="${labelX}" y="${yBot + 13}" text-anchor="middle" fill="${botColor}" font-size="10.5" font-weight="${awayWon ? '700' : '600'}" font-family="var(--font-mono, monospace)">${slot.awayScore}</text>`;
    }
  };

  // 左山 R16 (4試合)
  for (let i = 0; i < 4; i++) {
    const sl = r16Slots[i];
    const [y1, y2] = R16_Y[i];
    nodesHtml += renderNode(COL.L_R16.x, y1, COL.L_R16.w, sl.home, sl.homePlaceholder, {
      isWinner: sl.winnerSide === 'home',
      isLoser: sl.winnerSide === 'away',
      roundOrder: 1
    });
    nodesHtml += renderNode(COL.L_R16.x, y2, COL.L_R16.w, sl.away, sl.awayPlaceholder, {
      isWinner: sl.winnerSide === 'away',
      isLoser: sl.winnerSide === 'home',
      roundOrder: 1
    });
    addBranchConnector(COL.L_R16.x + COL.L_R16.w, COL.L_QF.x, 184, y1, y2, QF_Y[i], sl, false);
  }

  // 右山 R16 (4試合)
  for (let i = 0; i < 4; i++) {
    const sl = r16Slots[4 + i];
    const [y1, y2] = R16_Y[i];
    nodesHtml += renderNode(COL.R_R16.x, y1, COL.R_R16.w, sl.home, sl.homePlaceholder, {
      isWinner: sl.winnerSide === 'home',
      isLoser: sl.winnerSide === 'away',
      roundOrder: 1
    });
    nodesHtml += renderNode(COL.R_R16.x, y2, COL.R_R16.w, sl.away, sl.awayPlaceholder, {
      isWinner: sl.winnerSide === 'away',
      isLoser: sl.winnerSide === 'home',
      roundOrder: 1
    });
    addBranchConnector(COL.R_R16.x, COL.R_QF.x + COL.R_QF.w, 1096, y1, y2, QF_Y[i], sl, true);
  }

  // 左山 QF (2試合)
  for (let i = 0; i < 2; i++) {
    const sl = qfSlots[i];
    const y1 = QF_Y[i * 2];
    const y2 = QF_Y[i * 2 + 1];
    nodesHtml += renderNode(COL.L_QF.x, y1, COL.L_QF.w, sl.home, sl.homePlaceholder, {
      isWinner: sl.winnerSide === 'home',
      isLoser: sl.winnerSide === 'away',
      roundOrder: 2
    });
    nodesHtml += renderNode(COL.L_QF.x, y2, COL.L_QF.w, sl.away, sl.awayPlaceholder, {
      isWinner: sl.winnerSide === 'away',
      isLoser: sl.winnerSide === 'home',
      roundOrder: 2
    });
    addBranchConnector(COL.L_QF.x + COL.L_QF.w, COL.L_SF.x, 368, y1, y2, SF_Y[i], sl, false);
  }

  // 右山 QF (2試合)
  for (let i = 0; i < 2; i++) {
    const sl = qfSlots[2 + i];
    const y1 = QF_Y[i * 2];
    const y2 = QF_Y[i * 2 + 1];
    nodesHtml += renderNode(COL.R_QF.x, y1, COL.R_QF.w, sl.home, sl.homePlaceholder, {
      isWinner: sl.winnerSide === 'home',
      isLoser: sl.winnerSide === 'away',
      roundOrder: 2
    });
    nodesHtml += renderNode(COL.R_QF.x, y2, COL.R_QF.w, sl.away, sl.awayPlaceholder, {
      isWinner: sl.winnerSide === 'away',
      isLoser: sl.winnerSide === 'home',
      roundOrder: 2
    });
    addBranchConnector(COL.R_QF.x, COL.R_SF.x + COL.R_SF.w, 912, y1, y2, SF_Y[i], sl, true);
  }

  // 左山 SF (1試合)
  nodesHtml += renderNode(COL.L_SF.x, SF_Y[0], COL.L_SF.w, sfSlots[0].home, sfSlots[0].homePlaceholder, {
    isWinner: sfSlots[0].winnerSide === 'home',
    isLoser: sfSlots[0].winnerSide === 'away',
    roundOrder: 3
  });
  nodesHtml += renderNode(COL.L_SF.x, SF_Y[1], COL.L_SF.w, sfSlots[0].away, sfSlots[0].awayPlaceholder, {
    isWinner: sfSlots[0].winnerSide === 'away',
    isLoser: sfSlots[0].winnerSide === 'home',
    roundOrder: 3
  });
  addBranchConnector(COL.L_SF.x + COL.L_SF.w, COL.FINAL.x, 542, SF_Y[0], SF_Y[1], 250, sfSlots[0], false);

  // 右山 SF (1試合)
  nodesHtml += renderNode(COL.R_SF.x, SF_Y[0], COL.R_SF.w, sfSlots[1].home, sfSlots[1].homePlaceholder, {
    isWinner: sfSlots[1].winnerSide === 'home',
    isLoser: sfSlots[1].winnerSide === 'away',
    roundOrder: 3
  });
  nodesHtml += renderNode(COL.R_SF.x, SF_Y[1], COL.R_SF.w, sfSlots[1].away, sfSlots[1].awayPlaceholder, {
    isWinner: sfSlots[1].winnerSide === 'away',
    isLoser: sfSlots[1].winnerSide === 'home',
    roundOrder: 3
  });
  addBranchConnector(COL.R_SF.x, COL.FINAL.x + COL.FINAL.w, 738, SF_Y[0], SF_Y[1], 250, sfSlots[1], true);

  // 優勝接続ライン（中央 y=176 -> y=204）
  const champLineColor = championClub ? (isChampionPlayer ? '#2ecc71' : '#f1f5f9') : 'rgba(255,255,255,0.16)';
  const champLineWidth = championClub ? 2.4 : 1.4;
  svgLines += `<line x1="640" y1="176" x2="640" y2="204" stroke="${champLineColor}" stroke-width="${champLineWidth}"/>`;

  // 中央決勝カード
  const fHome = finalSlot.home;
  const fAway = finalSlot.away;
  const fHomeIsPlayer = isEuroTreePlayerClub(fHome, playerClub);
  const fAwayIsPlayer = isEuroTreePlayerClub(fAway, playerClub);
  if (fHomeIsPlayer || fAwayIsPlayer) hasPlayerInTree = true;
  const fHomeEmblem = fHome && typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(fHome, 18) : '';
  const fAwayEmblem = fAway && typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(fAway, 18) : '';
  const fHomeRowCls = [
    'euro-tree-final-row',
    fHome ? 'club-link-trigger' : '',
    fHomeIsPlayer ? 'is-player-team' : '',
    finalSlot.winnerSide === 'home' ? 'is-winner' : '',
    finalSlot.winnerSide === 'away' ? 'is-loser' : '',
    !fHome ? 'is-tbd' : ''
  ].filter(Boolean).join(' ');
  const fAwayRowCls = [
    'euro-tree-final-row',
    fAway ? 'club-link-trigger' : '',
    fAwayIsPlayer ? 'is-player-team' : '',
    finalSlot.winnerSide === 'away' ? 'is-winner' : '',
    finalSlot.winnerSide === 'home' ? 'is-loser' : '',
    !fAway ? 'is-tbd' : ''
  ].filter(Boolean).join(' ');
  const fHasPlayer = fHomeIsPlayer || fAwayIsPlayer;

  const finalCardHtml = `
    <div class="euro-tree-final-card ${fHasPlayer ? 'is-player-match' : ''}"${fHasPlayer ? ' data-tree-player="1" data-round-order="4"' : ''}>
      <div class="euro-tree-final-head mono">FINAL</div>
      <div class="${fHomeRowCls}" title="${escName(fHome ? fHome.name : '左山勝者')}"${buildClubLinkAttrs(fHome)}>
        <span class="euro-tree-final-team">${fHomeEmblem}<span class="euro-tree-node-name">${fHome ? fHome.name : '左山勝者'}</span></span>
        <span class="euro-tree-final-score mono">${finalSlot.played ? finalSlot.homeScore : '-'}</span>
      </div>
      <div class="${fAwayRowCls}" title="${escName(fAway ? fAway.name : '右山勝者')}"${buildClubLinkAttrs(fAway)}>
        <span class="euro-tree-final-team">${fAwayEmblem}<span class="euro-tree-node-name">${fAway ? fAway.name : '右山勝者'}</span></span>
        <span class="euro-tree-final-score mono">${finalSlot.played ? finalSlot.awayScore : '-'}</span>
      </div>
    </div>
  `;

  // 中央上部優勝エリア（SVGトロフィーアイコン使用・絵文字禁止）
  const trophyColor = championClub ? (isChampionPlayer ? '#2ecc71' : '#eab308') : '#64748b';
  const trophySvg = `<svg class="euro-tree-trophy-svg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="${trophyColor}" d="M7 4h10v2h3v3c0 2.2-1.6 4-3.7 4.4A5.5 5.5 0 0 1 13 16.9V19h3v2H8v-2h3v-2.1A5.5 5.5 0 0 1 7.7 13.4C5.6 13 4 11.2 4 9V6h3V4zm-1 4v1c0 1.2.8 2.2 1.9 2.4-.5-.8-.9-1.8-.9-2.9V8H6zm12 0h-1v.5c0 1.1-.4 2.1-.9 2.9 1.1-.2 1.9-1.2 1.9-2.4V8z"/></svg>`;
  const champEmblem = championClub && typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(championClub, 34) : '';
  const championHtml = championClub
    ? `
      <div class="euro-tree-champion ${isChampionPlayer ? 'is-player-champion' : ''}">
        <div class="euro-tree-champion-top">${trophySvg}<span class="euro-tree-champion-tag mono">優勝</span></div>
        <div class="euro-tree-champion-club club-link-trigger"${buildClubLinkAttrs(championClub)}>
          ${champEmblem}
          <span class="euro-tree-champion-name" title="${escName(championClub.name)}">${championClub.name}</span>
        </div>
      </div>
    `
    : `
      <div class="euro-tree-champion is-empty">
        ${trophySvg}
        <span class="euro-tree-champion-empty mono">優勝未定</span>
      </div>
    `;

  const roundHeadersHtml = `
    <span class="euro-tree-round-label mono" style="left:${COL.L_R16.x}px;width:${COL.L_R16.w}px;">ベスト16</span>
    <span class="euro-tree-round-label mono" style="left:${COL.L_QF.x}px;width:${COL.L_QF.w}px;">準々決勝</span>
    <span class="euro-tree-round-label mono" style="left:${COL.L_SF.x}px;width:${COL.L_SF.w}px;">準決勝</span>
    <span class="euro-tree-round-label mono" style="left:${COL.FINAL.x}px;width:${COL.FINAL.w}px;">決勝</span>
    <span class="euro-tree-round-label mono" style="left:${COL.R_SF.x}px;width:${COL.R_SF.w}px;">準決勝</span>
    <span class="euro-tree-round-label mono" style="left:${COL.R_QF.x}px;width:${COL.R_QF.w}px;">準々決勝</span>
    <span class="euro-tree-round-label mono" style="left:${COL.R_R16.x}px;width:${COL.R_R16.w}px;">ベスト16</span>
  `;

  // プレーオフ表示は日程・結果タブ（PO）へ統合、トーナメント表は純粋なR16〜FINALツリーのみ描画
  return `
    <div class="euro-bracket-wrap">
      <div class="euro-tree-shell" data-comp-key="${compKey}">
        <div class="euro-tree-viewport">
          <div class="euro-tree-canvas">
            <svg class="euro-tree-svg" viewBox="0 0 1280 496" width="1280" height="496" aria-hidden="true">
              ${svgLines}
              ${svgTexts}
            </svg>
            ${roundHeadersHtml}
            ${championHtml}
            ${finalCardHtml}
            ${nodesHtml}
          </div>
        </div>
      </div>
    </div>
  `;
}

// トーナメント表描画（国内カップはラウンド切替タブ、欧州コンペは固定左右対称ツリー）
function renderCupBracketHtml(compKey, overrideComp = null) {
  const comp = overrideComp || (gameState.competitions && gameState.competitions[compKey]);
  if (!comp || !comp.rounds) return '<p class="empty-state">大会データがありません</p>';

  const isEuroComp = (compKey === 'championsCup' || compKey === 'europaCup' || compKey === 'conferenceCup');
  if (isEuroComp) {
    return renderEuroSymmetricalBracketHtml(compKey);
  }

  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : (gameState.clubs && gameState.clubs.find(c => c.isPlayer));
  const isEft = comp.shortCode === 'EFT' || Boolean(comp.isEftSeeded);
  const is64ClubCup = Boolean(!isEft && (comp.is64ClubCup || Array.isArray(comp.rounds.R64)));
  const hasEarlyRounds = Boolean(!isEft && !is64ClubCup && (comp.rounds.R1 || comp.is92ClubSeeded));
  const roundShortLabels = isEft
    ? { R1: '1回戦', R32: '2回戦', R16: '3回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
    : (is64ClubCup
      ? { R64: '1回戦', R32: '2回戦', R16: '3回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
      : (hasEarlyRounds
        ? { R1: '1回戦', R2: '2回戦', R3: '3回戦', R32: '4回戦', R16: '5回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
        : { R32: '1回戦', R16: '2回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }));
  const roundFullLabels = isEft
    ? { R1: '1回戦 (D4全+D3下位8)', R32: '2回戦 (D3上位16シード合流 / ベスト32)', R16: '3回戦 / ベスト16', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
    : (is64ClubCup
      ? { R64: '1回戦 (全64クラブ)', R32: '2回戦 / ベスト32', R16: '3回戦 / ベスト16', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
      : (hasEarlyRounds
        ? { R1: '1回戦 (D3・D4参戦)', R2: '2回戦 (D2合流)', R3: '3回戦', R32: '4回戦 (D1合流 / ベスト32)', R16: '5回戦 / ベスト16', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
        : { R32: '1回戦 / ベスト32', R16: '2回戦 / ベスト16', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }));
  const keys = isEft
    ? ['R1', 'R32', 'R16', 'QF', 'SF', 'FINAL']
    : (is64ClubCup
      ? ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']
      : (hasEarlyRounds ? ['R1', 'R2', 'R3', 'R32', 'R16', 'QF', 'SF', 'FINAL'] : ['R32', 'R16', 'QF', 'SF', 'FINAL']));
  let latestRoundKey = keys[0];
  for (let i = keys.length - 1; i >= 0; i--) {
    if (getCupRoundMatches(comp, keys[i]).length > 0) {
      latestRoundKey = keys[i];
      break;
    }
  }

  const selState = gameState.selectedCupRounds && gameState.selectedCupRounds[compKey];
  let activeRoundKey = latestRoundKey;
  if (selState && keys.includes(selState.roundKey) && selState.latestAtSelection === latestRoundKey) {
    activeRoundKey = selState.roundKey;
  }

  let html = `<div class="cup-bracket-container" data-comp-key="${compKey}" data-latest-round="${latestRoundKey}">`;

  html += `<div class="cup-round-tabs" role="tablist" aria-label="ラウンド切替">`;
  keys.forEach(rk => {
    const rMatches = getCupRoundMatches(comp, rk);
    const hasMatches = rMatches.length > 0;
    const isAllPlayed = hasMatches && rMatches.every(m => m.played);
    const isCurrent = hasMatches && !isAllPlayed;
    const isActive = rk === activeRoundKey;
    const stateClass = !hasMatches ? 'is-upcoming' : (isAllPlayed ? 'is-done' : 'is-current');
    const dotHtml = isCurrent ? `<span class="cup-round-dot" aria-hidden="true"></span>` : '';
    html += `<button type="button" class="cup-round-tab-btn mono ${stateClass} ${isActive ? 'active' : ''}" data-cup-round="${rk}" data-comp-key="${compKey}" role="tab" aria-selected="${isActive ? 'true' : 'false'}">${dotHtml}<span>${roundShortLabels[rk] || rk}</span></button>`;
  });
  html += `</div>`;

  const escAttr = (str) => String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const buildCupClubAttrs = (club, fallbackId = '') => {
    const cid = (club && club.id) || fallbackId || '';
    const cname = (club && club.name) || '';
    if (!cid && !cname) return '';
    return ` data-open-club-id="${escAttr(cid)}" data-open-club-name="${escAttr(cname)}"`;
  };

  if (comp.winner && activeRoundKey === 'FINAL') {
    const winnerClub = comp.winner;
    const isWinnerPlayer = Boolean(
      (playerClub && winnerClub.id === playerClub.id) || winnerClub.isPlayer
    );
    const winnerEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(winnerClub, 24) : '';
    const winnerAttrs = buildCupClubAttrs(winnerClub);
    html += `
      <div class="cup-champion-bar ${isWinnerPlayer ? 'is-player-champion' : ''}">
        <span class="cup-champion-label mono">優勝</span>
        <div class="cup-champion-club ${winnerAttrs ? 'club-link-trigger' : ''}"${winnerAttrs}>
          ${winnerEmblem}
          <span class="cup-champion-name">${winnerClub.name || ''}</span>
        </div>
      </div>
    `;
  }

  const activeMatches = getCupRoundMatches(comp, activeRoundKey);
  const activeAllPlayed = activeMatches.length > 0 && activeMatches.every(m => m.played);
  const roundStatusText = activeMatches.length === 0
    ? '対戦決定前'
    : `${activeMatches.length}試合　${activeAllPlayed ? '完了' : '進行中'}`;

  html += `
    <div class="cup-round-meta">
      <span class="cup-round-meta-title mono">${roundFullLabels[activeRoundKey] || activeRoundKey}</span>
      <span class="cup-round-meta-status mono ${activeMatches.length > 0 && !activeAllPlayed ? 'is-live' : ''}">${roundStatusText}</span>
    </div>
  `;

  if (activeMatches.length === 0) {
    html += `<div class="bracket-match-placeholder mono">対戦決定前</div>`;
  } else {
    const gridMod = activeRoundKey === 'FINAL' ? 'is-final-round' : (activeRoundKey === 'SF' ? 'is-sf-round' : '');
    const emblemSize = activeRoundKey === 'FINAL' ? 24 : 18;
    html += `<div class="cup-round-matches-grid ${gridMod}">`;
    activeMatches.forEach(m => {
      const homeEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(m.homeClub, emblemSize) : '';
      const awayEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(m.awayClub, emblemSize) : '';
      const homePk = m.pkHome != null ? ` (${m.pkHome})` : '';
      const awayPk = m.pkAway != null ? ` (${m.pkAway})` : '';
      const homeScoreText = m.played
        ? `${m.homeScore}${homePk}`
        : (m.isTwoLeg && m.leg1 && m.leg1.played ? `${m.leg1.homeScore}` : '-');
      const awayScoreText = m.played
        ? `${m.awayScore}${awayPk}`
        : (m.isTwoLeg && m.leg1 && m.leg1.played ? `${m.leg1.awayScore}` : '-');
      const cupSubHtml = buildBracketMatchSublineHtml(m);
      const homeWinner = m.played && m.winnerId === m.homeId ? 'match-winner' : '';
      const awayWinner = m.played && m.winnerId === m.awayId ? 'match-winner' : '';
      const homeLoser = m.played && m.winnerId && m.winnerId !== m.homeId ? 'match-loser' : '';
      const awayLoser = m.played && m.winnerId && m.winnerId !== m.awayId ? 'match-loser' : '';
      const isHomePlayer = Boolean(
        playerClub && (m.homeId === playerClub.id || (m.homeClub && m.homeClub.id === playerClub.id))
      ) || Boolean(m.homeClub && m.homeClub.isPlayer);
      const isAwayPlayer = Boolean(
        playerClub && (m.awayId === playerClub.id || (m.awayClub && m.awayClub.id === playerClub.id))
      ) || Boolean(m.awayClub && m.awayClub.isPlayer);
      const isMyMatch = isHomePlayer || isAwayPlayer;

      const homeClubAttrs = buildCupClubAttrs(m.homeClub, m.homeId);
      const awayClubAttrs = buildCupClubAttrs(m.awayClub, m.awayId);

      html += `
        <div class="bracket-match-card ${m.played ? 'played' : 'upcoming'} ${isMyMatch ? 'is-player-match' : ''}">
          <div class="bracket-team-row ${homeWinner} ${homeLoser} ${isHomePlayer ? 'is-player-team' : ''} ${homeClubAttrs ? 'club-link-trigger' : ''}"${homeClubAttrs}>
            <div class="bracket-team-info">
              ${homeEmblem}
              <span class="bracket-team-name">${m.homeClub ? m.homeClub.name : 'TBD'}</span>
            </div>
            <span class="bracket-team-score mono">${homeScoreText}</span>
          </div>
          <div class="bracket-team-row ${awayWinner} ${awayLoser} ${isAwayPlayer ? 'is-player-team' : ''} ${awayClubAttrs ? 'club-link-trigger' : ''}"${awayClubAttrs}>
            <div class="bracket-team-info">
              ${awayEmblem}
              <span class="bracket-team-name">${m.awayClub ? m.awayClub.name : 'TBD'}</span>
            </div>
            <span class="bracket-team-score mono">${awayScoreText}</span>
          </div>
          ${cupSubHtml}
        </div>
      `;
    });
    html += `</div>`;
  }

  html += `</div>`;
  return html;
}

// グローバル公開
window.CHAMPIONSHIP_CLUBS_DEFINITIONS = CHAMPIONSHIP_CLUBS_DEFINITIONS;
window.LEAGUE_ONE_CLUBS_DEFINITIONS = LEAGUE_ONE_CLUBS_DEFINITIONS;
window.LEAGUE_TWO_CLUBS_DEFINITIONS = LEAGUE_TWO_CLUBS_DEFINITIONS;
window.SPAIN_CLUBS_DEFINITIONS = SPAIN_CLUBS_DEFINITIONS;
window.ITALY_CLUBS_DEFINITIONS = ITALY_CLUBS_DEFINITIONS;
window.GERMANY_CLUBS_DEFINITIONS = GERMANY_CLUBS_DEFINITIONS;
window.FRANCE_CLUBS_DEFINITIONS = FRANCE_CLUBS_DEFINITIONS;
window.OTHER_EURO_CLUBS_DEFINITIONS = OTHER_EURO_CLUBS_DEFINITIONS;
window.CLUB_CUSTOM_DESCRIPTIONS = CLUB_CUSTOM_DESCRIPTIONS;
window.getClubCustomDescription = getClubCustomDescription;
window.getAllBigFiveClubs = getAllBigFiveClubs;
window.getKnockoutRules = getKnockoutRules;
window.isTwoLegRound = isTwoLegRound;
window.simExtraTimeGoals = simExtraTimeGoals;
window.simulatePenaltyShootout = simulatePenaltyShootout;
window.simQuickMatch = simQuickMatch;
window.simKnockoutMatch = simKnockoutMatch;
window.initSeasonCompetitions = initSeasonCompetitions;
window.initLeagueTrophyCup = initLeagueTrophyCup;
window.initChampionshipLeague = initChampionshipLeague;
window.initLeagueOne = initLeagueOne;
window.initLeagueTwo = initLeagueTwo;
window.advanceLowerDivisionWeek = advanceLowerDivisionWeek;
window.advanceChampionshipWeek = advanceChampionshipWeek;
window.advanceLeagueOneWeek = advanceLeagueOneWeek;
window.advanceLeagueTwoWeek = advanceLeagueTwoWeek;
window.ensureDivisionMatchdayOffsets = ensureDivisionMatchdayOffsets;
window.advanceIndependentOtherDivisionsForDay = advanceIndependentOtherDivisionsForDay;
window.advanceOtherDivisionsOnMatchday = advanceOtherDivisionsOnMatchday;
window.getForeignLeagueDivKeys = getForeignLeagueDivKeys;
window.getCountryDivDefinitions = getCountryDivDefinitions;
window.getForeignManagedClubIdSet = getForeignManagedClubIdSet;
window.ensureForeignLeaguesInitialized = ensureForeignLeaguesInitialized;
window.advanceForeignLeaguesForDay = advanceForeignLeaguesForDay;
window.syncForeignLeaguesToSeasonEnd = syncForeignLeaguesToSeasonEnd;
window.evaluateForeignLeaguesPromotionAndRelegation = evaluateForeignLeaguesPromotionAndRelegation;
window.processForeignLeaguesPromotionAndRelegation = processForeignLeaguesPromotionAndRelegation;
window.snapshotActiveCountryToForeignLeague = snapshotActiveCountryToForeignLeague;
window.advanceEuroLeaguePhase = advanceEuroLeaguePhase;
window.finalizeEuroLeaguePhaseToKnockout = finalizeEuroLeaguePhaseToKnockout;
window.advanceEuroPlayoffRound = advanceEuroPlayoffRound;
window.finalizeEuroPlayoffToR16 = finalizeEuroPlayoffToR16;
window.runDivisionPromotionPlayoff = runDivisionPromotionPlayoff;
window.maybeSchedulePlayerPromotionPlayoff = maybeSchedulePlayerPromotionPlayoff;
window.advancePromotionPlayoffRound = advancePromotionPlayoffRound;
window.finishRemainingPromotionPlayoffInBackground = finishRemainingPromotionPlayoffInBackground;
window.evaluatePromotionAndRelegation = evaluatePromotionAndRelegation;
window.processPromotionAndRelegation = processPromotionAndRelegation;
window.ensurePlayableClubStructure = ensurePlayableClubStructure;
window.rehydrateCompetitionsClubRefs = rehydrateCompetitionsClubRefs;
window.injectCupMatchesIntoCalendar = injectCupMatchesIntoCalendar;
window.processCupMatchDay = processCupMatchDay;
window.finalizeCupMatch = finalizeCupMatch;
window.checkScheduleCongestion = checkScheduleCongestion;
window.renderChampionshipStandingsHtml = renderChampionshipStandingsHtml;
window.renderEuroLeaguePhaseStandingsHtml = renderEuroLeaguePhaseStandingsHtml;
window.renderEuroScheduleListHtml = renderEuroScheduleListHtml;
window.renderEuroSymmetricalBracketHtml = renderEuroSymmetricalBracketHtml;
window.renderCupBracketHtml = renderCupBracketHtml;
