'use strict';

/**
 * 選手ドット絵アバター（Pixel Avatar）ジェネレーター
 * - 48x48 の論理グリッドに Canvas 2D で1ピクセルずつ描画する高精細レトロモダン・ピクセルポートレート
 * - 円形バストアップ（Base Circle）＋3段スキントーン（ハイライト・ベース・影）
 * - 選手ごとの「アバター遺伝子（avatarData）」から決定論的に描画
 * - 国籍（地域プロファイル）と肌色・年齢に応じた髪型・髪色・目色・骨格・ヒゲの傾向を反映
 * - 生成済み画像はマスターCanvasおよびDataURLとしてインメモリキャッシュし、再描画コストを最小化
 * - 外部画像や重いライブラリは一切使用しない
 */

// ---------------------------------------------------------------------------
// パレット定義（スキントーン・髪型・髪色・顔パーツ・クラブカラー）
// ---------------------------------------------------------------------------

// スキントーン（肌色パレット）：ハイライト・中間色・影色の3段構成
const AVATAR_SKIN_TONES = [
  { key: 'fair',       label: '色白',       base: '#f0c5a3', shadow: '#d8a07c', highlight: '#fbe3cc', shade: '#d8a07c' },
  { key: 'tan',        label: '小麦色',     base: '#d29462', shadow: '#b07345', highlight: '#dfa87a', shade: '#b07345' },
  { key: 'olive',      label: '褐色',       base: '#bc7d4d', shadow: '#965a30', highlight: '#cc8f5f', shade: '#965a30' },
  { key: 'dark_brown', label: 'アフリカ系', base: '#7a4628', shadow: '#5a3018', highlight: '#8f5835', shade: '#5a3018' },
  { key: 'deep_black', label: '濃褐色',     base: '#4d2b1a', shadow: '#33190e', highlight: '#613923', shade: '#33190e' }
];

const AVATAR_HAIR_STYLES = [
  'short', 'spiky', 'perm', 'afro', 'dreads', 'buzz', 'centerpart', 'long',
  'fade', 'sidepart', 'slickback', 'cornrows', 'mohawk', 'ponytail', 'bald'
];
const AVATAR_HAIR_STYLE_LABELS = {
  short: '短髪クラシック', spiky: 'ツンツン', perm: 'パーマ', afro: 'アフロ',
  dreads: 'ドレッド', buzz: '坊主', centerpart: 'センター分け', long: 'ウェーブ長髪',
  fade: 'スキンフェード', sidepart: '七三・サイドパート', slickback: 'オールバック',
  cornrows: 'コーンロウ', mohawk: 'モヒカン', ponytail: 'ポニーテール', bald: 'スキンヘッド'
};

// 髪色パレット：黒、濃茶、明茶、金髪、プラチナ、赤茶、アッシュ/白髪
const AVATAR_HAIR_COLORS = [
  { key: 'black',       label: '黒',             base: '#1a1a1a', shadow: '#0c0c0c', highlight: '#333333', shade: '#0c0c0c' },
  { key: 'brown',       label: '濃茶',           base: '#3d2817', shadow: '#24170d', highlight: '#5c3d25', shade: '#24170d' },
  { key: 'light_brown', label: 'ライトブラウン', base: '#6f4a2a', shadow: '#4c3119', highlight: '#8d623b', shade: '#4c3119' },
  { key: 'blond',       label: '金髪',           base: '#c99a4a', shadow: '#96702d', highlight: '#e2bb69', shade: '#96702d' },
  { key: 'platinum',    label: 'プラチナブロンド', base: '#dfc784', shadow: '#b39954', highlight: '#f5e4ad', shade: '#b39954' },
  { key: 'auburn',      label: '赤茶',           base: '#8d3d24', shadow: '#612513', highlight: '#ab5233', shade: '#612513' },
  { key: 'grey',        label: 'アッシュ/白髪',  base: '#888888', shadow: '#5e5e5e', highlight: '#aaaaaa', shade: '#5e5e5e' }
];

const AVATAR_FACIAL_HAIR = ['none', 'stubble', 'mustache', 'goatee', 'beard', 'full_beard'];
const AVATAR_ACCESSORIES = ['none', 'glasses', 'round_glasses', 'band', 'hairtie'];
const AVATAR_FACE_SHAPES = ['oval', 'square', 'long', 'round'];
const AVATAR_BROW_STYLES = ['normal', 'thick', 'angled', 'thin'];
const AVATAR_EYE_COLORS = [
  { key: 'dark',  color: '#111827' },
  { key: 'brown', color: '#6b3e1b' },
  { key: 'blue',  color: '#2563eb' },
  { key: 'green', color: '#15803d' }
];
const AVATAR_NOSE_STYLES = ['standard', 'sharp', 'broad'];
const AVATAR_MOUTH_STYLES = ['neutral', 'smile', 'smirk', 'determined', 'open_smile'];
const AVATAR_FACE_MARKS = ['none', 'freckles', 'mole_cheek', 'mole_chin', 'scar_brow', 'laugh_lines'];
const AVATAR_EAR_ACCESSORIES = ['none', 'stud_l', 'stud_both'];

// 国籍ごとの肌色出現ウェイト [色白, 小麦色, 褐色, アフリカ系, 濃褐色]
const AVATAR_SKIN_WEIGHTS_BY_NATIONALITY = {
  England:     [34, 28, 12, 13, 13],
  Scotland:    [62, 26, 6, 3, 3],
  Wales:       [58, 28, 6, 4, 4],
  Ireland:     [64, 26, 5, 3, 2],
  France:      [24, 24, 14, 18, 20],
  Spain:       [22, 40, 26, 7, 5],
  Germany:     [44, 30, 12, 8, 6],
  Italy:       [22, 42, 26, 6, 4],
  Netherlands: [36, 26, 12, 14, 12],
  Portugal:    [16, 36, 30, 10, 8],
  Brazil:      [10, 22, 26, 24, 18],
  Argentina:   [24, 44, 24, 6, 2],
  Belgium:     [32, 26, 12, 15, 15],
  Croatia:     [50, 36, 10, 3, 1],
  Japan:       [42, 50, 8, 0, 0],
  Austria:     [52, 32, 10, 4, 2],
  Switzerland: [42, 34, 12, 7, 5],
  Denmark:     [66, 24, 6, 2, 2],
  Norway:      [68, 22, 6, 2, 2],
  Sweden:      [64, 24, 6, 3, 3],
  Turkey:      [20, 44, 30, 4, 2],
  Greece:      [22, 44, 28, 4, 2],
  Ukraine:     [56, 34, 8, 2, 0],
  Poland:      [60, 32, 6, 2, 0],
  Czechia:     [58, 34, 6, 2, 0],
  Serbia:      [48, 38, 12, 2, 0],
  Hungary:     [54, 36, 8, 2, 0],
  Romania:     [40, 42, 16, 2, 0],
  Bulgaria:    [42, 42, 14, 2, 0],
  Slovakia:    [56, 34, 8, 2, 0],
  Slovenia:    [54, 36, 8, 2, 0],
  Cyprus:      [20, 44, 30, 4, 2],
  Azerbaijan:  [20, 46, 30, 3, 1],
  Israel:      [24, 44, 26, 4, 2],
  Iceland:     [76, 20, 4, 0, 0],
  Finland:     [72, 22, 4, 1, 1],
  Uruguay:     [26, 42, 24, 5, 3],
  Colombia:    [10, 28, 32, 18, 12],
  Ecuador:     [8, 26, 36, 18, 12],
  Chile:       [18, 40, 34, 5, 3],
  Nigeria:     [0, 2, 8, 44, 46],
  Senegal:     [0, 1, 6, 42, 51],
  Morocco:     [12, 34, 40, 10, 4],
  IvoryCoast:  [0, 2, 7, 45, 46],
  Ghana:       [0, 1, 6, 43, 50],
  Egypt:       [8, 34, 42, 12, 4],
  Cameroon:    [0, 1, 7, 44, 48],
  SouthKorea:  [44, 48, 8, 0, 0],
  Australia:   [46, 34, 12, 4, 4],
  USA:         [30, 28, 18, 14, 10],
  Mexico:      [14, 38, 38, 6, 4],
  Canada:      [38, 28, 14, 11, 9]
};

// 国籍 -> 地域プロファイル分類
const AVATAR_REGION_BY_NATIONALITY = {
  Japan: 'east_asia', SouthKorea: 'east_asia',
  England: 'uk_ireland', Scotland: 'uk_ireland', Wales: 'uk_ireland', Ireland: 'uk_ireland', Australia: 'uk_ireland', Canada: 'uk_ireland',
  Denmark: 'nordic', Norway: 'nordic', Sweden: 'nordic', Iceland: 'nordic', Finland: 'nordic',
  France: 'western_central_eu', Germany: 'western_central_eu', Netherlands: 'western_central_eu', Belgium: 'western_central_eu', Austria: 'western_central_eu', Switzerland: 'western_central_eu', USA: 'western_central_eu',
  Spain: 'mediterranean', Italy: 'mediterranean', Portugal: 'mediterranean', Greece: 'mediterranean', Turkey: 'mediterranean', Cyprus: 'mediterranean', Israel: 'mediterranean', Azerbaijan: 'mediterranean',
  Croatia: 'eastern_eu', Ukraine: 'eastern_eu', Poland: 'eastern_eu', Czechia: 'eastern_eu', Serbia: 'eastern_eu', Hungary: 'eastern_eu', Romania: 'eastern_eu', Bulgaria: 'eastern_eu', Slovakia: 'eastern_eu', Slovenia: 'eastern_eu',
  Brazil: 'south_america', Argentina: 'south_america', Uruguay: 'south_america', Colombia: 'south_america', Ecuador: 'south_america', Chile: 'south_america', Mexico: 'south_america',
  Nigeria: 'west_central_africa', Senegal: 'west_central_africa', IvoryCoast: 'west_central_africa', Ghana: 'west_central_africa', Cameroon: 'west_central_africa',
  Morocco: 'north_africa', Egypt: 'north_africa'
};

// 地域別の髪型・髪色・目色・骨格・ヒゲ・アクセ傾向
const AVATAR_REGION_STYLE_PROFILES = {
  east_asia: {
    // 黒・濃茶中心、ツンツン/センター分け/短髪/フェード多め、アフロ/ドレッド/コーンロウ極少、ヒゲ控えめ
    hairStyleBias: { short: 1.3, spiky: 1.5, perm: 1.1, afro: 0.0, dreads: 0.0, buzz: 1.1, centerpart: 1.8, long: 1.1, fade: 1.2, sidepart: 1.3, slickback: 0.9, cornrows: 0.0, mohawk: 0.6, ponytail: 0.6, bald: 0.4 },
    hairColorBias: { black: 2.8, brown: 1.2, light_brown: 0.7, blond: 0.12, platinum: 0.08, auburn: 0.15, grey: 1.0 },
    eyeColorWeights: [76, 22, 1, 1], // dark, brown, blue, green
    faceShapeWeights: [38, 18, 22, 22], // oval, square, long, round
    browStyleWeights: [42, 26, 16, 16],
    noseStyleWeights: [55, 25, 20],
    beardFactor: 0.45,
    bandFactor: 1.1
  },
  uk_ireland: {
    // 短髪/フェード/七三/赤茶・金髪・ライトブラウンの比率高め
    hairStyleBias: { short: 1.3, spiky: 1.1, perm: 0.9, afro: 0.9, dreads: 0.9, buzz: 1.2, centerpart: 1.0, long: 0.9, fade: 1.6, sidepart: 1.4, slickback: 1.1, cornrows: 0.9, mohawk: 0.9, ponytail: 0.7, bald: 1.1 },
    hairColorBias: { black: 0.8, brown: 1.2, light_brown: 1.6, blond: 1.5, platinum: 1.1, auburn: 2.2, grey: 1.1 },
    eyeColorWeights: [20, 26, 38, 16],
    faceShapeWeights: [30, 32, 22, 16],
    browStyleWeights: [34, 30, 22, 14],
    noseStyleWeights: [46, 36, 18],
    beardFactor: 1.05,
    bandFactor: 0.9
  },
  nordic: {
    // 金髪・プラチナ・長髪・センター分け・オールバック・青目・面長/角型が多い
    hairStyleBias: { short: 1.0, spiky: 0.9, perm: 0.7, afro: 0.3, dreads: 0.3, buzz: 0.8, centerpart: 1.5, long: 1.8, fade: 1.1, sidepart: 1.3, slickback: 1.6, cornrows: 0.3, mohawk: 0.7, ponytail: 1.7, bald: 0.8 },
    hairColorBias: { black: 0.35, brown: 0.8, light_brown: 1.6, blond: 2.8, platinum: 2.6, auburn: 1.1, grey: 1.0 },
    eyeColorWeights: [8, 16, 58, 18],
    faceShapeWeights: [28, 30, 30, 12],
    browStyleWeights: [36, 22, 22, 20],
    noseStyleWeights: [40, 48, 12],
    beardFactor: 1.1,
    bandFactor: 1.3
  },
  western_central_eu: {
    hairStyleBias: { short: 1.2, spiky: 1.1, perm: 1.1, afro: 1.0, dreads: 1.0, buzz: 1.0, centerpart: 1.2, long: 1.0, fade: 1.5, sidepart: 1.3, slickback: 1.2, cornrows: 1.0, mohawk: 1.0, ponytail: 0.9, bald: 1.0 },
    hairColorBias: { black: 0.9, brown: 1.2, light_brown: 1.4, blond: 1.5, platinum: 1.1, auburn: 1.1, grey: 1.0 },
    eyeColorWeights: [24, 30, 32, 14],
    faceShapeWeights: [32, 28, 24, 16],
    browStyleWeights: [36, 28, 22, 14],
    noseStyleWeights: [45, 35, 20],
    beardFactor: 1.0,
    bandFactor: 1.0
  },
  mediterranean: {
    // 濃茶・黒・パーマ・オールバック・七三・髭率高・オリーブ〜小麦色肌と相性良
    hairStyleBias: { short: 1.1, spiky: 1.0, perm: 1.4, afro: 0.5, dreads: 0.5, buzz: 1.0, centerpart: 1.1, long: 1.3, fade: 1.3, sidepart: 1.3, slickback: 1.7, cornrows: 0.5, mohawk: 0.9, ponytail: 1.2, bald: 1.1 },
    hairColorBias: { black: 1.6, brown: 1.8, light_brown: 1.1, blond: 0.45, platinum: 0.25, auburn: 0.5, grey: 1.1 },
    eyeColorWeights: [34, 46, 10, 10],
    faceShapeWeights: [32, 28, 26, 14],
    browStyleWeights: [28, 42, 22, 8],
    noseStyleWeights: [38, 46, 16],
    beardFactor: 1.45,
    bandFactor: 1.2
  },
  eastern_eu: {
    // 坊主/スキンヘッド/フェード/短髪/角張った輪郭・鋭い眉・無精髭が多い
    hairStyleBias: { short: 1.3, spiky: 1.0, perm: 0.6, afro: 0.2, dreads: 0.2, buzz: 1.8, centerpart: 0.9, long: 0.9, fade: 1.4, sidepart: 1.1, slickback: 1.3, cornrows: 0.2, mohawk: 1.0, ponytail: 0.8, bald: 1.4 },
    hairColorBias: { black: 0.9, brown: 1.4, light_brown: 1.5, blond: 1.2, platinum: 0.8, auburn: 0.7, grey: 1.0 },
    eyeColorWeights: [22, 30, 32, 16],
    faceShapeWeights: [24, 40, 22, 14],
    browStyleWeights: [26, 36, 30, 8],
    noseStyleWeights: [42, 42, 16],
    beardFactor: 1.25,
    bandFactor: 0.7
  },
  south_america: {
    // フェード/モヒカン/パーマ/ツンツン/ヘアバンド/陽気な表情多め
    hairStyleBias: { short: 1.0, spiky: 1.3, perm: 1.4, afro: 1.2, dreads: 1.3, buzz: 1.1, centerpart: 0.9, long: 1.2, fade: 1.8, sidepart: 0.9, slickback: 1.0, cornrows: 1.4, mohawk: 1.7, ponytail: 1.1, bald: 0.8 },
    hairColorBias: { black: 1.8, brown: 1.5, light_brown: 1.0, blond: 0.6, platinum: 0.9, auburn: 0.4, grey: 0.9 },
    eyeColorWeights: [42, 44, 7, 7],
    faceShapeWeights: [32, 26, 20, 22],
    browStyleWeights: [34, 34, 22, 10],
    noseStyleWeights: [44, 28, 28],
    beardFactor: 1.15,
    bandFactor: 1.6
  },
  west_central_africa: {
    // 坊主/フェード/アフロ/ドレッド/コーンロウ/モヒカン中心、黒・一部金ブリーチ/プラチナ系アクセント
    hairStyleBias: { short: 0.9, spiky: 0.5, perm: 0.7, afro: 2.2, dreads: 2.5, buzz: 1.7, centerpart: 0.2, long: 0.4, fade: 1.9, sidepart: 0.2, slickback: 0.2, cornrows: 2.6, mohawk: 1.3, ponytail: 0.7, bald: 1.3 },
    hairColorBias: { black: 2.8, brown: 0.9, light_brown: 0.4, blond: 0.25, platinum: 0.2, auburn: 0.1, grey: 0.8 },
    eyeColorWeights: [64, 34, 1, 1],
    faceShapeWeights: [28, 30, 18, 24],
    browStyleWeights: [36, 36, 18, 10],
    noseStyleWeights: [26, 14, 60],
    beardFactor: 1.2,
    bandFactor: 1.4
  },
  north_africa: {
    // フェード/パーマ/短髪/濃い眉・濃い髭多め
    hairStyleBias: { short: 1.2, spiky: 1.1, perm: 1.6, afro: 0.8, dreads: 0.5, buzz: 1.3, centerpart: 0.8, long: 0.8, fade: 1.8, sidepart: 1.0, slickback: 1.2, cornrows: 0.6, mohawk: 1.1, ponytail: 0.6, bald: 0.9 },
    hairColorBias: { black: 2.2, brown: 1.6, light_brown: 0.7, blond: 0.25, platinum: 0.15, auburn: 0.25, grey: 1.0 },
    eyeColorWeights: [48, 42, 5, 5],
    faceShapeWeights: [30, 32, 24, 14],
    browStyleWeights: [24, 46, 24, 6],
    noseStyleWeights: [36, 40, 24],
    beardFactor: 1.5,
    bandFactor: 1.1
  }
};

// 肌色ごとの髪色ベースウェイト [black, brown, light_brown, blond, platinum, auburn, grey]
const AVATAR_HAIR_COLOR_WEIGHTS_BY_SKIN = [
  [18, 28, 18, 20, 6, 9, 1],
  [36, 34, 14, 10, 2, 3, 1],
  [58, 30, 6, 4, 1, 0, 1],
  [84, 12, 2, 1, 1, 0, 0],
  [92, 6, 1, 1, 0, 0, 0]
];

// 肌色ごとの髪型ベースウェイト
// [short, spiky, perm, afro, dreads, buzz, centerpart, long, fade, sidepart, slickback, cornrows, mohawk, ponytail, bald]
const AVATAR_HAIR_STYLE_WEIGHTS_BY_SKIN = [
  [18, 12, 8, 0, 0, 10, 14, 10, 12, 10, 9, 0, 6, 6, 5],
  [17, 13, 10, 1, 1, 10, 12, 9, 14, 9, 8, 1, 7, 5, 5],
  [15, 11, 12, 3, 4, 12, 9, 8, 15, 7, 7, 4, 7, 5, 5],
  [10, 5, 7, 15, 17, 16, 2, 2, 16, 2, 2, 17, 7, 4, 6],
  [9, 4, 6, 18, 20, 17, 1, 1, 16, 1, 1, 19, 6, 3, 6]
];

// 全20クラブのユニフォーム（ファースト）カラー [メイン, 襟・アクセント]
const CLUB_KIT_COLORS = {
  manchester_b:  ['#6cabdd', '#ffffff'],
  manchester_r:  ['#da291c', '#ffffff'],
  liverpool_b:   ['#c8102e', '#f6eb61'],
  northlondon_a: ['#ef0107', '#ffffff'],
  london_fc:     ['#034694', '#ffffff'],
  northlondon_w: ['#f2f2f2', '#132257'],
  newcastle_u:   ['#241f20', '#ffffff'],
  aston_v:       ['#670e36', '#95bfe5'],
  brighton_g:    ['#0057b8', '#ffffff'],
  eastlondon_h:  ['#7a263a', '#1bb1e7'],
  southlondon_p: ['#1b458f', '#c4122e'],
  westlondon_c:  ['#f5f5f5', '#000000'],
  westlondon_b:  ['#e30613', '#ffffff'],
  midlands_w:    ['#fdb913', '#231f20'],
  merseyside_b:  ['#003399', '#ffffff'],
  southcoast_c:  ['#da291c', '#111111'],
  nottingham_r:  ['#dd0000', '#ffffff'],
  leicester_f:   ['#003090', '#fdbe11'],
  southampton_s: ['#d71920', '#ffffff'],
  ipswich_t:     ['#3a64a3', '#ffffff']
};
const AVATAR_DEFAULT_KIT = ['#334155', '#e2e8f0'];

// ---------------------------------------------------------------------------
// ヘルパー＆乱数ユーティリティ
// ---------------------------------------------------------------------------
function findSkinPalette(key) {
  if (!key) return AVATAR_SKIN_TONES[1];
  if (key === 'fair') return AVATAR_SKIN_TONES[0];
  if (key === 'tan' || key === 'medium') return AVATAR_SKIN_TONES[1];
  if (key === 'olive') return AVATAR_SKIN_TONES[2];
  if (key === 'dark_brown' || key === 'brown') return AVATAR_SKIN_TONES[3];
  if (key === 'deep_black' || key === 'dark') return AVATAR_SKIN_TONES[4];
  return AVATAR_SKIN_TONES.find(s => s.key === key) || AVATAR_SKIN_TONES[1];
}

function findHairPalette(key) {
  if (!key) return AVATAR_HAIR_COLORS[0];
  if (key === 'black') return AVATAR_HAIR_COLORS[0];
  if (key === 'brown') return AVATAR_HAIR_COLORS[1];
  if (key === 'light_brown') return AVATAR_HAIR_COLORS[2];
  if (key === 'blond') return AVATAR_HAIR_COLORS[3];
  if (key === 'platinum') return AVATAR_HAIR_COLORS[4];
  if (key === 'auburn' || key === 'red') return AVATAR_HAIR_COLORS[5];
  if (key === 'grey' || key === 'gray') return AVATAR_HAIR_COLORS[6];
  return AVATAR_HAIR_COLORS.find(h => h.key === key) || AVATAR_HAIR_COLORS[0];
}

function findEyeColorHex(key, skinColorKey = 'tan') {
  const found = AVATAR_EYE_COLORS.find(e => e.key === key);
  if (found) return found.color;
  return (skinColorKey === 'fair' || skinColorKey === 'tan') ? '#2563eb' : '#111827';
}

function getRegionProfileForNationality(nationality) {
  const regionKey = AVATAR_REGION_BY_NATIONALITY[nationality] || 'western_central_eu';
  return AVATAR_REGION_STYLE_PROFILES[regionKey] || AVATAR_REGION_STYLE_PROFILES.western_central_eu;
}

function avatarHashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function avatarWeightedPick(weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

function hexToRgb(hex) {
  const h = (hex || '#000000').replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) || 0,
    parseInt(h.slice(2, 4), 16) || 0,
    parseInt(h.slice(4, 6), 16) || 0
  ];
}

function shadeHex(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amount)));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

// ---------------------------------------------------------------------------
// アバター遺伝子の生成
// ---------------------------------------------------------------------------
/**
 * 国籍・年齢に相関したアバター遺伝子をランダム決定
 * @param {string} nationality
 * @param {number} age
 * @param {function} [rng] 乱数関数（省略時 Math.random）
 */
function generateAvatarData(nationality, age, rng = Math.random) {
  const a = typeof age === 'number' ? age : 25;
  const profile = getRegionProfileForNationality(nationality);
  const skinWeights = AVATAR_SKIN_WEIGHTS_BY_NATIONALITY[nationality] || [28, 30, 16, 14, 12];
  const skinIdx = avatarWeightedPick(skinWeights, rng);

  // 髪色：肌色ベースウェイト × 国籍地域バイアス（若手は白髪を除外）
  const baseHairColorW = AVATAR_HAIR_COLOR_WEIGHTS_BY_SKIN[skinIdx] || AVATAR_HAIR_COLOR_WEIGHTS_BY_SKIN[1];
  const mergedHairColorW = AVATAR_HAIR_COLORS.map((hc, idx) => {
    const bias = (profile.hairColorBias && typeof profile.hairColorBias[hc.key] === 'number')
      ? profile.hairColorBias[hc.key]
      : 1;
    let w = baseHairColorW[idx] * bias;
    if (hc.key === 'grey' && a < 30) w = 0;
    return w;
  });
  let hairColorIdx = avatarWeightedPick(mergedHairColorW, rng);
  if (AVATAR_HAIR_COLORS[hairColorIdx].key === 'grey' && a < 30) hairColorIdx = 0;

  // 髪型：肌色ベースウェイト × 国籍地域バイアス × 年齢補正（若手はスキンヘッド抑止、ベテランは少し上昇）
  const baseHairStyleW = AVATAR_HAIR_STYLE_WEIGHTS_BY_SKIN[skinIdx] || AVATAR_HAIR_STYLE_WEIGHTS_BY_SKIN[1];
  const mergedHairStyleW = AVATAR_HAIR_STYLES.map((hs, idx) => {
    const bias = (profile.hairStyleBias && typeof profile.hairStyleBias[hs] === 'number')
      ? profile.hairStyleBias[hs]
      : 1;
    let ageMult = 1;
    if (hs === 'bald') ageMult = a <= 23 ? 0.15 : a >= 32 ? 2.2 : 0.9;
    else if ((hs === 'spiky' || hs === 'mohawk') && a >= 33) ageMult = 0.45;
    else if ((hs === 'sidepart' || hs === 'slickback') && a >= 28) ageMult = 1.3;
    return baseHairStyleW[idx] * bias * ageMult;
  });
  const hairStyleIdx = avatarWeightedPick(mergedHairStyleW, rng);
  const chosenHairStyle = AVATAR_HAIR_STYLES[hairStyleIdx];

  // 年齢・国籍に応じたヒゲ率
  const beardBoost = a >= 34 ? 24 : a >= 30 ? 14 : a <= 19 ? -18 : 0;
  const beardFactor = profile.beardFactor || 1.0;
  const rawFacial = [
    Math.max(8, Math.round(48 - beardBoost * beardFactor)),
    Math.max(1, Math.round((14 + beardBoost * 0.25) * beardFactor)),
    Math.max(1, Math.round((8 + beardBoost * 0.15) * beardFactor)),
    Math.max(1, Math.round((12 + beardBoost * 0.25) * beardFactor)),
    Math.max(1, Math.round((12 + beardBoost * 0.25) * beardFactor)),
    Math.max(1, Math.round((6 + Math.max(0, beardBoost) * 0.2) * beardFactor))
  ];
  const facialIdx = avatarWeightedPick(rawFacial, rng);

  // アクセサリー（長髪・ポニテはヘアバンド／ヘアゴム率アップ）
  const bandF = profile.bandFactor || 1.0;
  const longBoost = (chosenHairStyle === 'long' || chosenHairStyle === 'ponytail' || chosenHairStyle === 'dreads') ? 2.2 : 1.0;
  const accWeights = [
    80,
    a >= 35 ? 6 : 3, // glasses
    a >= 35 ? 4 : 2, // round_glasses
    Math.round(8 * bandF * longBoost), // band
    (chosenHairStyle === 'long' || chosenHairStyle === 'ponytail') ? 10 : 1 // hairtie
  ];
  const accessoryIdx = avatarWeightedPick(accWeights, rng);

  // 目色（肌色濃淡でも自然さを補正しつつ地域傾向を反映）
  const baseEyeW = [...(profile.eyeColorWeights || [35, 35, 20, 10])];
  if (skinIdx >= 3) {
    baseEyeW[0] *= 2.0;
    baseEyeW[1] *= 1.4;
    baseEyeW[2] = Math.max(0, Math.round(baseEyeW[2] * 0.1));
    baseEyeW[3] = Math.max(0, Math.round(baseEyeW[3] * 0.1));
  }
  const eyeColorIdx = avatarWeightedPick(baseEyeW, rng);
  const faceShapeIdx = avatarWeightedPick(profile.faceShapeWeights || [32, 26, 24, 18], rng);
  const browStyleIdx = avatarWeightedPick(profile.browStyleWeights || [36, 28, 22, 14], rng);
  const noseStyleIdx = avatarWeightedPick(profile.noseStyleWeights || [45, 35, 20], rng);
  const mouthStyleIdx = avatarWeightedPick([36, 24, 16, 16, 8], rng);

  // 特徴パーツ（そばかす・ほくろ・古傷・目尻シワ）
  const freckleW = (skinIdx <= 1 && (AVATAR_HAIR_COLORS[hairColorIdx].key === 'auburn' || AVATAR_HAIR_COLORS[hairColorIdx].key === 'blond')) ? 14 : (skinIdx === 0 ? 7 : 2);
  const laughW = a >= 33 ? 18 : a >= 29 ? 8 : 0;
  const scarW = a >= 25 ? 4 : 2;
  const faceMarkIdx = avatarWeightedPick([76, freckleW, 6, 5, scarW, laughW], rng);

  // 耳元ピアス（若手・中堅の南米/欧州/アフリカ等で出やすい）
  const earBoost = (bandF >= 1.1 && a <= 31) ? 1.5 : 1.0;
  const earAccIdx = avatarWeightedPick([86, Math.round(9 * earBoost), Math.round(5 * earBoost)], rng);

  return {
    skinColor: AVATAR_SKIN_TONES[skinIdx].key,
    hairStyle: chosenHairStyle,
    hairColor: AVATAR_HAIR_COLORS[hairColorIdx].key,
    facialHair: AVATAR_FACIAL_HAIR[facialIdx],
    accessories: AVATAR_ACCESSORIES[accessoryIdx],
    eyeVariant: Math.floor(rng() * 6),
    eyeColor: AVATAR_EYE_COLORS[eyeColorIdx].key,
    faceShape: AVATAR_FACE_SHAPES[faceShapeIdx],
    browStyle: AVATAR_BROW_STYLES[browStyleIdx],
    noseStyle: AVATAR_NOSE_STYLES[noseStyleIdx],
    mouthStyle: AVATAR_MOUTH_STYLES[mouthStyleIdx],
    faceMark: AVATAR_FACE_MARKS[faceMarkIdx],
    earAccessory: AVATAR_EAR_ACCESSORIES[earAccIdx],
    jerseyColor: null
  };
}

/**
 * 旧セーブデータ等で avatarData を持たない選手、または旧バージョンの遺伝子へ
 * 選手IDをシードとした決定論的遺伝子・新パーツを補完
 */
function ensurePlayerAvatarData(player) {
  if (!player) return null;
  const seed = avatarHashString(String(player.id || player.name || 'player'));
  const seededRng = createSeededRandom(seed);
  if (!player.avatarData || !player.avatarData.skinColor) {
    player.avatarData = generateAvatarData(player.nationality, player.age, seededRng);
    return player.avatarData;
  }
  const ad = player.avatarData;
  if (!ad.faceShape || !ad.browStyle || !ad.eyeColor || !ad.noseStyle || !ad.mouthStyle || !ad.faceMark || !ad.earAccessory) {
    const fallback = generateAvatarData(player.nationality, player.age, seededRng);
    if (!ad.faceShape) ad.faceShape = fallback.faceShape;
    if (!ad.browStyle) ad.browStyle = fallback.browStyle;
    if (!ad.eyeColor) ad.eyeColor = fallback.eyeColor;
    if (!ad.noseStyle) ad.noseStyle = fallback.noseStyle;
    if (!ad.mouthStyle) ad.mouthStyle = fallback.mouthStyle;
    if (!ad.faceMark) ad.faceMark = fallback.faceMark;
    if (!ad.earAccessory) ad.earAccessory = fallback.earAccessory;
  }
  return ad;
}

// ---------------------------------------------------------------------------
// 所属クラブ・ユニフォームカラー解決
// ---------------------------------------------------------------------------
function findAvatarClubForPlayer(player) {
  if (!player || typeof gameState === 'undefined' || !gameState) return null;
  if (Array.isArray(gameState.clubs)) {
    for (const c of gameState.clubs) {
      if ((c.players || []).some(p => p.id === player.id)) return c;
      if ((c.youthSquad || []).some(p => p.id === player.id)) return c;
      if (player.clubId && c.id === player.clubId) return c;
    }
  }
  const comps = gameState.competitions;
  if (comps) {
    const pools = [
      comps.championship && comps.championship.clubs,
      comps.preseasonCup && comps.preseasonCup.participants,
      comps.championsCup && comps.championsCup.participants,
      comps.europaCup && comps.europaCup.participants,
      comps.conferenceCup && comps.conferenceCup.participants
    ];
    for (const pool of pools) {
      if (!Array.isArray(pool)) continue;
      for (const c of pool) {
        if (!c) continue;
        if ((c.players || []).some(p => p.id === player.id)) return c;
        if (player.clubId && c.id === player.clubId) return c;
      }
    }
  }
  if (player.sellerClub && typeof player.sellerClub === 'object') {
    return player.sellerClub;
  }
  if (player.euroClubId && typeof findEuropeanClubDefinitionById === 'function') {
    const euroDef = findEuropeanClubDefinitionById(player.euroClubId);
    if (euroDef) return euroDef;
  }
  if (player.clubId && typeof findEuropeanClubDefinitionById === 'function') {
    const euroDef = findEuropeanClubDefinitionById(player.clubId);
    if (euroDef) return euroDef;
  }
  return null;
}

const AVATAR_GK_KIT_CANDIDATES = [
  ['#f1c40f', '#111827', 'solid'],
  ['#00d2d3', '#111827', 'solid'],
  ['#ff6b35', '#ffffff', 'solid'],
  ['#a855f7', '#ffffff', 'solid'],
  ['#10b981', '#ffffff', 'solid']
];

function isGoalkeeperAvatarPlayer(player) {
  if (!player || player.isSecretary || player.isManager || player.isCoach) return false;
  const pos = String(player.pos || player.position || '').trim().toUpperCase();
  return pos === 'GK';
}

function _isAvatarKitColorClose(hexA, hexB) {
  if (!hexA || !hexB) return false;
  if (typeof isKitColorClash === 'function') {
    try {
      return Boolean(isKitColorClash(hexA, hexB));
    } catch (e) {}
  }
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const dist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  return dist < 135;
}

function pickAvatarGoalkeeperKit(outfieldKit, resolvedClub) {
  const bgPrimary = Array.isArray(outfieldKit) && outfieldKit[0] ? outfieldKit[0] : AVATAR_DEFAULT_KIT[0];
  if (resolvedClub && resolvedClub.kit && resolvedClub.kit.gk && resolvedClub.kit.gk.primary) {
    return [
      resolvedClub.kit.gk.primary,
      resolvedClub.kit.gk.secondary || '#111827',
      resolvedClub.kit.gk.pattern || 'solid',
      bgPrimary
    ];
  }
  const avoidPrimary = Array.isArray(outfieldKit) && outfieldKit[0] ? outfieldKit[0] : null;
  for (const cand of AVATAR_GK_KIT_CANDIDATES) {
    if (!avoidPrimary || !_isAvatarKitColorClose(cand[0], avoidPrimary)) {
      return [cand[0], cand[1], cand[2], bgPrimary];
    }
  }
  return [AVATAR_GK_KIT_CANDIDATES[0][0], AVATAR_GK_KIT_CANDIDATES[0][1], AVATAR_GK_KIT_CANDIDATES[0][2], bgPrimary];
}

function _resolveOutfieldAvatarKitColors(player, club) {
  if (Array.isArray(club) && club.length >= 2) {
    return { kit: [club[0], club[1], club[2] || null], resolvedClub: null };
  }
  if (club && Array.isArray(club.kitColors) && club.kitColors.length >= 2) {
    return { kit: [club.kitColors[0], club.kitColors[1], club.kitColors[2] || null], resolvedClub: club };
  }

  const resolvedClub = club || findAvatarClubForPlayer(player);
  if (resolvedClub) {
    if (
      resolvedClub.kit &&
      resolvedClub.kit.home &&
      resolvedClub.kit.home.primary &&
      (resolvedClub.customIdentity || resolvedClub.kit._customized || resolvedClub.kit.home._customized)
    ) {
      return {
        kit: [
          resolvedClub.kit.home.primary,
          resolvedClub.kit.home.secondary || '#ffffff',
          resolvedClub.kit.home.pattern || null
        ],
        resolvedClub
      };
    }
    if (Array.isArray(resolvedClub.kitColors) && resolvedClub.kitColors.length >= 2) {
      return {
        kit: [resolvedClub.kitColors[0], resolvedClub.kitColors[1], resolvedClub.kitColors[2] || null],
        resolvedClub
      };
    }
    if (resolvedClub.kit && resolvedClub.kit.home && resolvedClub.kit.home.primary) {
      return {
        kit: [
          resolvedClub.kit.home.primary,
          resolvedClub.kit.home.secondary || '#ffffff',
          resolvedClub.kit.home.pattern || null
        ],
        resolvedClub
      };
    }
    if (resolvedClub.id && CLUB_KIT_COLORS[resolvedClub.id]) {
      return { kit: CLUB_KIT_COLORS[resolvedClub.id], resolvedClub };
    }
    if (resolvedClub.primaryColor) {
      return {
        kit: [resolvedClub.primaryColor, resolvedClub.secondaryColor || '#ffffff', resolvedClub.pattern || null],
        resolvedClub
      };
    }
    if (resolvedClub.emblem && resolvedClub.emblem.primaryColor) {
      return {
        kit: [resolvedClub.emblem.primaryColor, resolvedClub.emblem.secondaryColor || '#ffffff', resolvedClub.emblem.pattern || null],
        resolvedClub
      };
    }
  }
  return { kit: AVATAR_DEFAULT_KIT, resolvedClub: resolvedClub || null };
}

function getAvatarKitColors(player, club) {
  if (player && player.isSecretary) {
    return Array.isArray(player.kitColors) && player.kitColors.length >= 2 ? player.kitColors : ['#1e293b', '#38bdf8'];
  }
  if (player && player.isManager) {
    return ['#222a35', '#ffffff'];
  }
  if (player && player.isCoach) {
    return getCoachKitColors(player.category);
  }

  const { kit, resolvedClub } = _resolveOutfieldAvatarKitColors(player, club);
  if (isGoalkeeperAvatarPlayer(player)) {
    return pickAvatarGoalkeeperKit(kit, resolvedClub);
  }
  return kit;
}

// ---------------------------------------------------------------------------
// 16-bit レトロモダン・ピクセルポートレート描画コア（32x32 グリッド）
// ---------------------------------------------------------------------------
/**
 * 共通ヘルパー：後ろ髪レイヤー描画（円形48x48 ＆ バスト立ち絵48x54共用）
 */
function drawPixelAvatarBackHair(ctx, ox, oy, genes, hair, extraLongBottom = false) {
  const px = (x, y, w = 1, h = 1) => ctx.fillRect(ox + x, oy + y, w, h);
  const set = (c) => { ctx.fillStyle = c; };
  const style = genes.hairStyle || 'short';

  set(hair.base);
  if (style === 'afro') {
    px(11, 3, 26, 3);
    px(8, 6, 32, 4);
    px(6, 10, 36, 12);
    px(8, 22, 32, 4);
    px(10, 26, 6, 3); px(32, 26, 6, 3);
    set(hair.shadow);
    for (let y = 5; y < 27; y += 2) {
      for (let x = 7 + (y % 4 === 1 ? 2 : 0); x < 41; x += 4) {
        if ((x - 24) * (x - 24) + (y - 15) * (y - 15) <= 270) px(x, y, 2, 1);
      }
    }
    set(hair.highlight);
    for (let y = 5; y < 15; y += 3) {
      for (let x = 13 + (y % 4); x < 35; x += 5) px(x, y, 2, 1);
    }
  } else if (style === 'long') {
    const extH = extraLongBottom ? 32 : 26;
    px(11, 10, 26, extH);
    if (!extraLongBottom) px(12, 36, 24, 3);
    set(hair.shadow);
    px(11, 21, 3, extH - 9); px(34, 21, 3, extH - 9);
    set(hair.highlight);
    px(13, 15, 2, 18); px(33, 15, 2, 18);
  } else if (style === 'dreads' || style === 'cornrows') {
    const len = extraLongBottom ? 30 : (style === 'cornrows' ? 22 : 25);
    const cols = style === 'cornrows' ? [10, 13, 33, 36] : [9, 12, 34, 37];
    for (const x of cols) {
      set(hair.base); px(x, 12, 2, len);
      set(hair.shadow); for (let y = 14; y < 12 + len; y += 4) px(x, y, 2, 1);
      set(hair.highlight); for (let y = 15; y < 12 + len; y += 4) px(x, y, 1, 2);
    }
  } else if (style === 'ponytail') {
    const tailLen = extraLongBottom ? 26 : 19;
    px(20, 14, 8, 6);
    px(18, 20, 12, tailLen);
    px(19, 20 + tailLen, 10, 3);
    set(hair.shadow);
    px(18, 22, 2, tailLen);
    px(28, 22, 2, tailLen);
    set(hair.highlight);
    px(22, 21, 2, Math.max(6, tailLen - 4));
    if (genes.accessories === 'hairtie' || genes.isFemale) {
      set('#f43f5e');
      px(20, 19, 8, 2);
    }
  } else if (extraLongBottom && style === 'centerpart') {
    px(12, 13, 24, 26);
    set(hair.shadow);
    px(12, 26, 3, 12);
    px(33, 26, 3, 12);
  }
}

/**
 * 48x48 グリッドへ円形バストアップのドット絵を描画
 * @param {CanvasRenderingContext2D} ctx 既に scale 済みのコンテキスト
 */
function drawPixelAvatarOnContext(ctx, genes, age, kit, roleType = 'player') {
  const px = (x, y, w = 1, h = 1) => ctx.fillRect(x, y, w, h);
  const set = (c) => { ctx.fillStyle = c; };

  const skin = findSkinPalette(genes.skinColor);
  let hair = findHairPalette(genes.hairColor);
  if (age >= 34) hair = findHairPalette('grey');

  const [kitMain, kitAccent, kitPattern, kitBgColor] = kit || AVATAR_DEFAULT_KIT;

  ctx.clearRect(0, 0, 48, 48);

  // 1. 【背景円（Base Circle）】
  ctx.save();
  ctx.beginPath();
  ctx.arc(24, 24, 22.5, 0, Math.PI * 2);
  ctx.closePath();
  set('#1c2026');
  ctx.fill();
  ctx.clip(); // 円形クリッピング

  // アンビエントライト（クラブカラーの微かな光 ＋ 上部ソフトハイライト。GKも背景はフィールド主色と統一）
  const [kr, kg, kb] = hexToRgb(kitBgColor || kitMain);
  ctx.fillStyle = `rgba(${kr}, ${kg}, ${kb}, 0.16)`;
  ctx.fillRect(0, 0, 48, 48);
  set('rgba(255, 255, 255, 0.04)');
  px(0, 0, 48, 17);

  // 2. 【後ろ髪レイヤー（頭部・首の背面）】
  drawPixelAvatarBackHair(ctx, 0, 0, genes, hair, false);

  // 3. 【首と顎下の深い影】
  set(skin.base);
  px(19, 32, 10, 7);
  set(skin.shadow);
  px(19, 32, 10, 3); // 顎の直下の濃い影
  px(19, 35, 2, 4); px(27, 35, 2, 4); // 首の両脇の影

  // 4. 【ユニフォーム襟元（Kit Collar & Kit Pattern）】
  set(kitMain);
  px(16, 37, 16, 2);
  px(12, 39, 24, 2);
  px(8, 41, 32, 2);
  px(4, 43, 40, 5);

  if (roleType === 'player') {
    const patternSeed = avatarHashString(`${kitMain}|${kitAccent}`) % 4;
    const pName = kitPattern || '';
    if (pName === 'stripes-vertical' || pName === 'pinstripes' || pName === 'royal-stripes' || (!pName && patternSeed === 1)) {
      // 縦ストライプ
      set(kitAccent);
      for (const sx of [10, 16, 22, 28, 34]) {
        px(sx, 42, pName === 'pinstripes' ? 1 : 2, 6);
      }
    } else if (pName === 'hoops' || pName === 'chest-band' || (!pName && patternSeed === 2)) {
      // 横ボーダー / 胸帯
      set(kitAccent);
      px(6, 43, 36, 2);
      if (pName !== 'chest-band') px(4, 46, 40, 1);
    } else if (pName === 'sash-diagonal' || pName === 'dual-sash' || pName === 'chevron' || pName === 'herringbone' || pName === 'lightning' || (!pName && patternSeed === 3)) {
      // 斜めサッシュ / シェブロン風
      set(kitAccent);
      px(14, 40, 4, 2);
      px(17, 42, 4, 2);
      px(20, 44, 4, 2);
      px(23, 46, 4, 2);
    } else if (pName === 'split-vertical' || pName === 'quarters') {
      set(kitAccent);
      px(24, 39, 20, 9);
    } else if (pName === 'center-band') {
      set(kitAccent);
      px(21, 39, 6, 9);
    } else if (pName === 'halves-horizontal') {
      set(kitAccent);
      px(4, 44, 40, 4);
    } else if (pName === 'checkers' || pName === 'argyle') {
      set(kitAccent);
      for (let cx = 8; cx < 40; cx += 6) {
        px(cx, 42, 3, 2);
        px(cx + 3, 44, 3, 2);
      }
    }
    // 胸元ハイライト（左肩・鎖骨周辺）
    set(shadeHex(kitMain, 18));
    px(11, 40, 5, 1);
    px(32, 40, 4, 1);
  }

  // ユニフォーム裾・影側の立体陰影
  set(shadeHex(kitMain, -32));
  px(4, 46, 40, 2);
  px(34, 41, 10, 7); // 右半身の陰影

  if (roleType === 'manager') {
    // 監督専用：ダークスーツのラペル・白ワイシャツ・ネクタイ・ポケットチーフ
    set('#f8fafc');
    px(19, 37, 10, 5);
    px(21, 42, 6, 6);
    set(shadeHex(kitMain, 18));
    px(16, 37, 3, 3); px(29, 37, 3, 3);
    px(18, 40, 3, 3); px(27, 40, 3, 3);
    px(19, 43, 2, 5); px(27, 43, 2, 5);
    // ポケットチーフ
    set('#e2e8f0');
    px(30, 44, 3, 1);
    // ネクタイ（深紅）
    set('#991b1b');
    px(22, 39, 4, 2);
    set('#b91c1c');
    px(23, 41, 2, 7);
  } else if (roleType === 'coach') {
    // コーチ専用：スタンドカラー・センタージップ・肩ライン
    set(shadeHex(kitMain, 20));
    px(17, 37, 14, 3);
    px(11, 40, 5, 1); px(32, 40, 5, 1);
    set('#0f172a');
    px(20, 38, 8, 2);
    set(kitAccent);
    px(23, 40, 2, 8);
    px(8, 42, 4, 1); px(36, 42, 4, 1);
  } else if (roleType === 'secretary') {
    // 秘書専用：オフィスジャケット＋白インナー＋スカーフ/ネクタイ＋ブローチ
    set('#f8fafc');
    px(19, 37, 10, 5);
    px(21, 42, 6, 6);
    set(shadeHex(kitMain, 16));
    px(16, 37, 3, 3); px(29, 37, 3, 3);
    px(18, 40, 3, 3); px(27, 40, 3, 3);
    px(19, 43, 2, 5); px(27, 43, 2, 5);
    set('#fbbf24');
    px(17, 44, 1, 2); // ラペルブローチ
    if (genes.isFemale) {
      set(kitAccent);
      px(21, 39, 6, 2);
      px(22, 41, 4, 3);
      set(shadeHex(kitAccent, -24));
      px(21, 41, 1, 2); px(26, 41, 1, 2);
    } else {
      set(shadeHex(kitAccent, -20));
      px(22, 39, 4, 2);
      set(kitAccent);
      px(23, 41, 2, 7);
    }
  } else {
    // 襟元（Collar）Vネックまたはリブカラー
    set(kitAccent);
    px(16, 37, 3, 2); px(29, 37, 3, 2);
    px(18, 39, 3, 2); px(27, 39, 3, 2);
    px(20, 41, 3, 2); px(25, 41, 3, 2);
    px(22, 43, 4, 1);

    // 襟元中央の隙間（首元の影肌）
    set(skin.shadow);
    px(21, 37, 6, 2);
    px(21, 39, 6, 2);
    px(22, 41, 4, 2);

    // 肩・袖のアクセントストライプ
    set(kitAccent);
    px(7, 42, 3, 6);
    px(38, 42, 3, 6);

    // 左胸の小型クラブエンブレム
    set('#fbbf24');
    px(29, 43, 3, 3);
    set(shadeHex(kitMain, -28));
    px(30, 44, 1, 1);
  }

  // 5〜13: 顔（耳・輪郭・眉・目・鼻・口・髭・前髪・アクセサリー）共通レイヤーを描画
  drawPixelAvatarFaceAndHairLayers(ctx, 0, 0, genes, hair, age, kitAccent, false);

  ctx.restore();

  // 14. 【外周リング】
  ctx.beginPath();
  ctx.arc(24, 24, 22.8, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#252a32';
  ctx.stroke();
}

/**
 * 共通ヘルパー：顔の輪郭〜表情〜前髪〜アクセサリーを描画（48x48円形・バスト立ち絵共用）
 */
function drawPixelAvatarFaceAndHairLayers(ctx, ox, oy, genes, hair, age, kitAccent, isBust = false) {
  const px = (x, y, w = 1, h = 1) => ctx.fillRect(ox + x, oy + y, w, h);
  const set = (c) => { ctx.fillStyle = c; };
  const skin = findSkinPalette(genes.skinColor);
  const isVeteranSaltPepper = age >= 31 && age < 34 && hair.key !== 'grey' && hair.key !== 'blond' && hair.key !== 'platinum';
  const style = genes.hairStyle || 'short';
  const faceShape = genes.faceShape || 'oval';

  // 5. 【耳 ＋ ピアス】
  const earOffset = faceShape === 'round' ? 1 : (faceShape === 'long' ? -1 : 0);
  set(skin.base);
  px(12 - earOffset, 19, 3, 6); px(33 + earOffset, 19, 3, 6);
  set(skin.shadow);
  px(13 - earOffset, 20, 2, 4); px(33 + earOffset, 20, 2, 4);
  if (genes.earAccessory === 'stud_l' || genes.earAccessory === 'stud_both') {
    set('#e2e8f0');
    px(13 - earOffset, 24, 1, 1);
    if (genes.earAccessory === 'stud_both') {
      px(34 + earOffset, 24, 1, 1);
    }
  }

  // 6. 【顔の輪郭（4種：oval / square / long / round）】
  set(skin.base);
  if (faceShape === 'square') {
    px(16, 12, 16, 3);
    px(15, 15, 18, 14);
    px(16, 29, 16, 2);
    px(18, 31, 12, 1);
    px(20, 32, 8, 1);
    px(21, 33, 6, 1);
    set(skin.shadow);
    px(31, 15, 2, 14);
    if (!genes.isFemale) {
      px(15, 27, 2, 2); px(30, 27, 2, 2);
    }
    px(18, 31, 2, 1); px(28, 31, 2, 1);
    px(20, 32, 8, 1);
    set(skin.highlight);
    px(18, 13, 10, 2);
    px(16, 17, 2, 6);
  } else if (faceShape === 'long') {
    px(17, 11, 14, 4);
    px(16, 15, 16, 14);
    px(17, 29, 14, 2);
    px(19, 31, 10, 1);
    px(20, 32, 8, 1);
    px(21, 33, 6, 1);
    set(skin.shadow);
    px(30, 15, 2, 14);
    px(17, 29, 2, 2); px(29, 29, 2, 2);
    px(20, 32, 8, 1);
    set(skin.highlight);
    px(19, 12, 8, 2);
    px(17, 17, 2, 6);
  } else if (faceShape === 'round') {
    px(15, 13, 18, 3);
    px(14, 16, 20, 11);
    px(15, 27, 18, 3);
    px(17, 30, 14, 2);
    px(19, 32, 10, 1);
    px(21, 33, 6, 1);
    set(skin.shadow);
    px(32, 16, 2, 11);
    px(16, 30, 2, 1); px(30, 30, 2, 1);
    px(19, 32, 10, 1);
    set(skin.highlight);
    px(17, 14, 10, 2);
    px(15, 18, 2, 6);
  } else {
    // oval（標準）
    px(16, 12, 16, 3);
    px(15, 15, 18, 13);
    px(16, 28, 16, 2);
    px(17, 30, 14, 1);
    px(19, 31, 10, 1);
    px(20, 32, 8, 1);
    px(21, 33, 6, 1);
    set(skin.shadow);
    px(31, 15, 2, 13);
    if (!genes.isFemale) {
      px(16, 29, 2, 1); px(30, 29, 2, 1);
    }
    px(18, 31, 2, 1); px(28, 31, 2, 1);
    px(20, 32, 8, 1);
    set(skin.highlight);
    px(18, 13, 9, 2);
    px(16, 17, 2, 5);
  }

  // 頬骨・目の下の立体シェーディング
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  px(17, 23, 3, 1); px(28, 23, 3, 1); // 目の下の薄い影
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  px(16, 23, 2, 2); px(30, 23, 2, 2); // 頬骨ハイライト

  // 特徴パーツ（そばかす・ほくろ・古傷・ほうれい線）
  const faceMark = genes.faceMark || 'none';
  if (faceMark === 'freckles') {
    ctx.fillStyle = 'rgba(130, 68, 36, 0.45)';
    px(17, 23); px(19, 24); px(16, 25); px(18, 25);
    px(29, 23); px(31, 24); px(28, 25); px(30, 25);
    px(23, 23); px(25, 23);
  } else if (faceMark === 'mole_cheek') {
    set('#4a2c1d');
    px(18, 25, 1, 1);
  } else if (faceMark === 'mole_chin') {
    set('#4a2c1d');
    px(28, 30, 1, 1);
  } else if (faceMark === 'scar_brow') {
    set(skin.highlight);
    px(17, 16, 1, 1); px(18, 17, 1, 1); px(18, 19, 1, 1);
    set(skin.shadow);
    px(18, 16, 1, 1); px(19, 17, 1, 2);
  } else if (faceMark === 'laugh_lines' || age >= 32) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    px(19, 26, 1, 3); px(28, 26, 1, 3);
    px(15, 21, 1, 1); px(32, 21, 1, 1);
  }

  // 女性・若手チーク表現
  if (isBust && genes.isFemale) {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.24)';
    px(16, 25, 3, 2);
    px(29, 25, 3, 2);
  }

  // 7. 【眉（4種：normal / thick / angled / thin）】
  const browColor = hair.key === 'blond' || hair.key === 'platinum'
    ? '#8a6425'
    : hair.key === 'grey'
      ? '#4a4a4a'
      : hair.shadow;
  const browStyle = genes.browStyle || 'normal';
  set(browColor);
  if (browStyle === 'thick') {
    px(16, 17, 5, 2); px(27, 17, 5, 2);
    px(20, 18, 2, 1); px(26, 18, 2, 1);
  } else if (browStyle === 'angled') {
    px(16, 17, 2, 1); px(18, 18, 3, 1); px(20, 19, 1, 1);
    px(30, 17, 2, 1); px(27, 18, 3, 1); px(27, 19, 1, 1);
  } else if (browStyle === 'thin') {
    px(17, 18, 4, 1); px(27, 18, 4, 1);
  } else {
    px(17, 17, 4, 1); px(27, 17, 4, 1);
    px(16, 18, 2, 1); px(30, 18, 2, 1);
    px(20, 18, 1, 1); px(27, 18, 1, 1);
  }

  // 8. 【目（6パターン × 4虹彩色：全パターンで下段白線にならないよう瞳・虹彩を縦芯まで描画）】
  const ev = (genes.eyeVariant || 0) % 6;
  const irisColor = findEyeColorHex(genes.eyeColor, genes.skinColor);
  const scleraColor = '#e8edf3';
  const lidLine = '#111827';
  const pupilDark = '#0f172a';
  set(skin.shadow);
  px(17, 19, 4, 1); px(27, 19, 4, 1);

  if (ev === 1) {
    // 精悍な切れ長目（上まぶた暗＋下段に虹彩と瞳孔、白目は外側のみ）
    set(lidLine);
    px(16, 20, 5, 1); px(27, 20, 5, 1);
    set(scleraColor);
    px(16, 21, 1, 1); px(31, 21, 1, 1);
    px(20, 21, 1, 1); px(27, 21, 1, 1);
    set(irisColor);
    px(17, 21, 3, 1); px(28, 21, 3, 1);
    set(pupilDark);
    px(18, 21, 2, 1); px(28, 21, 2, 1);
  } else if (ev === 2) {
    // 大きめ爽やか目（上下2pxしっかり瞳＋1pxキャッチライト）
    set(scleraColor);
    px(16, 20, 5, 2); px(27, 20, 5, 2);
    set(irisColor);
    px(18, 20, 2, 2); px(28, 20, 2, 2);
    set(pupilDark);
    px(18, 21, 2, 1); px(28, 21, 2, 1);
    set('#ffffff');
    px(19, 20, 1, 1); px(28, 20, 1, 1);
  } else if (ev === 3) {
    // 優しめ垂れ目（目尻を落とした2px瞳）
    set(scleraColor);
    px(17, 20, 4, 2); px(27, 20, 4, 2);
    set(irisColor);
    px(18, 20, 2, 2); px(28, 20, 2, 2);
    set(pupilDark);
    px(18, 20, 1, 2); px(29, 20, 1, 2);
    set(skin.shadow);
    px(16, 21, 1, 1); px(31, 21, 1, 1);
  } else if (ev === 4) {
    // クールな細目（細めでも中央2pxに虹彩・瞳孔を配置し白線化しない）
    set(lidLine);
    px(17, 20, 4, 1); px(27, 20, 4, 1);
    set(scleraColor);
    px(16, 21, 1, 1); px(31, 21, 1, 1);
    px(20, 21, 1, 1); px(27, 21, 1, 1);
    set(irisColor);
    px(17, 21, 3, 1); px(28, 21, 3, 1);
    set(pupilDark);
    px(18, 21, 1, 1); px(29, 21, 1, 1);
  } else if (ev === 5) {
    // 鋭い闘志目（強めの黒まぶた＋縦2px虹彩＆瞳孔で力強い視線）
    set(lidLine);
    px(16, 19, 4, 1); px(28, 19, 4, 1);
    set(scleraColor);
    px(16, 20, 5, 2); px(27, 20, 5, 2);
    set(irisColor);
    px(18, 20, 2, 2); px(28, 20, 2, 2);
    set(pupilDark);
    px(18, 20, 2, 1); px(28, 20, 2, 1);
    set(lidLine);
    px(16, 20, 1, 1); px(31, 20, 1, 1);
  } else {
    // 標準目
    set(scleraColor);
    px(17, 20, 4, 2); px(27, 20, 4, 2);
    set(irisColor);
    px(18, 20, 2, 2); px(28, 20, 2, 2);
    set(pupilDark);
    px(18, 20, 1, 2); px(29, 20, 1, 2);
  }

  // 女性はまつ毛を少し強調
  if (genes.isFemale) {
    set('#1e293b');
    px(15, 20, 2, 1); px(31, 20, 2, 1);
  }

  // 9. 【鼻（3種：standard / sharp / broad）】
  const noseStyle = genes.noseStyle || 'standard';
  if (noseStyle === 'sharp') {
    set(skin.highlight);
    px(23, 20, 1, 5);
    set(skin.shadow);
    px(23, 25, 2, 1);
    px(22, 25, 1, 1); px(25, 25, 1, 1);
  } else if (noseStyle === 'broad') {
    set(skin.highlight);
    px(23, 21, 2, 3);
    set(skin.shadow);
    px(22, 25, 4, 1);
    px(21, 24, 1, 1); px(26, 24, 1, 1);
    px(23, 26, 2, 1);
  } else {
    set(skin.highlight);
    px(23, 21, 1, 4);
    set(skin.shadow);
    px(23, 25, 2, 1);
    px(21, 25, 1, 1); px(26, 25, 1, 1);
  }

  // 10. 【口・表情（5種：neutral / smile / smirk / determined / open_smile）】
  const mouthStyle = genes.mouthStyle || 'neutral';
  const lipColor = genes.isFemale ? '#b84a5a' : '#7a3328';
  set(lipColor);
  if (mouthStyle === 'smile') {
    px(21, 29, 6, 1);
    px(20, 28, 1, 1); px(27, 28, 1, 1);
    if (genes.isFemale && isBust) {
      px(22, 30, 4, 1);
    }
  } else if (mouthStyle === 'smirk') {
    px(21, 29, 6, 1);
    px(27, 28, 1, 1);
  } else if (mouthStyle === 'determined') {
    px(20, 29, 8, 1);
    set(skin.shadow);
    px(20, 28, 1, 1); px(27, 28, 1, 1);
  } else if (mouthStyle === 'open_smile') {
    px(20, 28, 1, 1); px(27, 28, 1, 1);
    px(21, 30, 6, 1);
    set('#f8fafc');
    px(21, 29, 6, 1);
  } else {
    px(21, 29, 6, 1);
    if (genes.isFemale && isBust) {
      px(20, 28, 1, 1); px(27, 28, 1, 1);
    }
  }
  set(skin.shadow);
  px(22, 31, 4, 1);

  // 11. 【髭（6種）】
  const facial = genes.isFemale ? 'none' : (genes.facialHair || 'none');
  const beardColor = hair.base;
  const beardShadow = hair.shadow;

  if (facial === 'stubble') {
    ctx.fillStyle = hair.key === 'blond' || hair.key === 'platinum'
      ? 'rgba(130, 100, 50, 0.25)'
      : 'rgba(15, 20, 28, 0.24)';
    px(16, 26, 2, 4); px(30, 26, 2, 4);
    px(18, 27, 12, 6);
    set(lipColor);
    px(21, 29, 6, 1);
  } else if (facial === 'mustache') {
    set(beardColor);
    px(19, 27, 10, 2);
    set(beardShadow);
    px(19, 28, 2, 1); px(27, 28, 2, 1);
  } else if (facial === 'goatee') {
    set(beardColor);
    px(20, 27, 8, 2);
    px(22, 30, 4, 2);
    px(21, 32, 6, 2);
    set(beardShadow);
    px(21, 33, 6, 1);
  } else if (facial === 'beard') {
    set(beardColor);
    px(15, 22, 2, 7); px(31, 22, 2, 7);
    px(17, 27, 3, 4); px(28, 27, 3, 4);
    px(20, 27, 8, 2);
    px(18, 30, 12, 3);
    set(beardShadow);
    px(20, 32, 8, 2);
    set(lipColor);
    px(21, 29, 6, 1);
  } else if (facial === 'full_beard') {
    set(beardColor);
    px(15, 20, 2, 10); px(31, 20, 2, 10);
    px(16, 25, 4, 6); px(28, 25, 4, 6);
    px(19, 27, 10, 2);
    px(17, 29, 14, 4);
    px(20, 33, 8, 2);
    set(beardShadow);
    px(19, 33, 10, 2);
    set(lipColor);
    px(21, 29, 6, 1);
  } else if (age >= 28 && !genes.isFemale) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
    px(17, 27, 14, 5);
  }

  // 12. 【前髪・トップヘアレイヤー（15種）】
  set(hair.base);
  switch (style) {
    case 'short':
      px(16, 7, 16, 2);
      px(15, 9, 18, 5);
      px(14, 14, 3, 4); px(31, 14, 3, 4);
      set(hair.highlight);
      px(18, 9, 10, 2);
      set(skin.shadow);
      px(14, 15, 1, 4); px(33, 15, 1, 4);
      break;
    case 'fade':
      px(16, 6, 16, 2);
      px(15, 8, 18, 6);
      px(15, 14, 2, 2); px(31, 14, 2, 2);
      set(hair.highlight);
      px(18, 7, 11, 2);
      set(hair.shadow);
      px(16, 13, 16, 1);
      ctx.fillStyle = hair.base;
      ctx.globalAlpha = 0.42;
      px(14, 14, 2, 4); px(32, 14, 2, 4);
      ctx.globalAlpha = 1.0;
      break;
    case 'sidepart':
      px(16, 7, 16, 2);
      px(15, 9, 18, 5);
      px(14, 14, 3, 4); px(31, 14, 3, 4);
      px(21, 13, 10, 2);
      set(skin.base);
      px(18, 10, 2, 3); // サイドの分け目
      set(hair.highlight);
      px(21, 9, 10, 2);
      set(hair.shadow);
      px(15, 13, 5, 1);
      break;
    case 'slickback':
      px(17, 6, 14, 2);
      px(15, 8, 18, 4);
      px(14, 12, 2, 6); px(32, 12, 2, 6);
      set(hair.highlight);
      px(18, 8, 3, 3); px(23, 8, 3, 3); px(28, 8, 3, 3);
      set(hair.shadow);
      px(16, 11, 16, 1);
      break;
    case 'spiky':
      px(15, 10, 18, 4);
      px(14, 14, 2, 3); px(32, 14, 2, 3);
      px(16, 6, 3, 4);
      px(20, 4, 3, 6);
      px(25, 4, 3, 6);
      px(29, 7, 3, 4);
      set(hair.highlight);
      px(21, 5, 1, 3); px(26, 5, 1, 3);
      set(hair.shadow);
      px(15, 12, 18, 2);
      break;
    case 'perm':
      px(15, 7, 18, 2);
      px(13, 9, 22, 6);
      px(12, 15, 4, 6); px(32, 15, 4, 6);
      set(hair.highlight);
      for (let y = 9; y < 17; y += 3) {
        for (let x = 15 + (y % 4 === 0 ? 0 : 2); x < 33; x += 4) px(x, y, 2, 1);
      }
      set(hair.shadow);
      for (let y = 10; y < 18; y += 3) {
        for (let x = 16 + (y % 4 === 0 ? 0 : 2); x < 32; x += 4) px(x, y, 2, 1);
      }
      break;
    case 'afro':
      px(15, 10, 18, 4);
      set(hair.shadow);
      px(15, 12, 18, 2);
      break;
    case 'dreads':
      px(15, 9, 18, 3);
      for (const x of [13, 18, 26, 31]) {
        set(hair.base); px(x, 10, 3, 12);
        set(hair.shadow); px(x, 15, 3, 1); px(x, 20, 3, 1);
        set(hair.highlight); px(x, 12, 1, 3);
      }
      break;
    case 'cornrows':
      px(16, 8, 16, 5);
      set(skin.shadow);
      for (const x of [18, 22, 26, 30]) {
        px(x, 8, 1, 5);
      }
      set(hair.highlight);
      for (const x of [16, 20, 24, 28]) {
        px(x, 9, 2, 3);
      }
      break;
    case 'mohawk':
      px(21, 3, 6, 11);
      px(22, 2, 4, 2);
      set(hair.highlight);
      px(23, 4, 2, 7);
      set(hair.shadow);
      px(21, 12, 6, 2);
      ctx.fillStyle = hair.base;
      ctx.globalAlpha = 0.28;
      px(15, 10, 6, 4); px(27, 10, 6, 4);
      ctx.globalAlpha = 1.0;
      break;
    case 'buzz':
      ctx.fillStyle = hair.base;
      ctx.globalAlpha = 0.48;
      px(16, 9, 16, 2);
      px(15, 11, 18, 3);
      px(14, 14, 2, 4); px(32, 14, 2, 4);
      ctx.globalAlpha = 1.0;
      break;
    case 'bald':
      set(skin.highlight);
      px(19, 10, 8, 2);
      px(17, 12, 14, 2);
      set('rgba(255, 255, 255, 0.22)');
      px(20, 10, 5, 1);
      break;
    case 'centerpart':
      px(16, 7, 16, 2);
      px(15, 9, 18, 5);
      px(14, 14, 4, isBust ? 13 : 6); px(30, 14, 4, isBust ? 13 : 6);
      if (isBust) {
        px(12, 21, 4, 10); px(32, 21, 4, 10);
      }
      set(skin.base);
      px(23, 10, 2, 4);
      set(hair.shadow);
      px(21, 13, 2, 3); px(25, 13, 2, 3);
      set(hair.highlight);
      px(18, 9, 4, 2); px(26, 9, 4, 2);
      if (isBust) {
        px(13, 16, 2, 9); px(33, 16, 2, 9);
      }
      break;
    case 'ponytail':
      px(16, 8, 16, 2);
      px(15, 10, 18, 3);
      px(14, 13, 2, 5); px(32, 13, 2, 5);
      set(hair.highlight);
      px(18, 9, 11, 2);
      set(hair.shadow);
      px(16, 12, 16, 1);
      break;
    case 'long':
      px(16, 7, 16, 2);
      px(15, 9, 18, 5);
      px(12, 14, 4, isBust ? 24 : 18); px(32, 14, 4, isBust ? 24 : 18);
      set(hair.highlight);
      px(18, 9, 10, 2);
      px(13, 16, 2, isBust ? 17 : 12); px(33, 16, 2, isBust ? 17 : 12);
      set(hair.shadow);
      px(16, 12, 16, 2);
      break;
    default:
      px(16, 7, 16, 2);
      px(15, 9, 18, 5);
      set(hair.highlight);
      px(18, 9, 12, 2);
  }

  if (isVeteranSaltPepper && style !== 'buzz' && style !== 'bald') {
    set('rgba(220, 225, 230, 0.65)');
    px(16, 10); px(21, 11); px(27, 10); px(31, 12); px(15, 15); px(32, 16);
  }

  // 13. 【アクセサリー（5種）】
  if (genes.accessories === 'glasses') {
    set('#232830');
    px(15, 19, 6, 1); px(15, 23, 6, 1);
    px(15, 20, 1, 3); px(21, 20, 1, 3);
    px(27, 19, 6, 1); px(27, 23, 6, 1);
    px(26, 20, 1, 3); px(32, 20, 1, 3);
    px(22, 20, 4, 1);
    px(14, 20, 1, 1); px(33, 20, 1, 1);
    ctx.fillStyle = 'rgba(210, 235, 255, 0.28)';
    px(16, 20, 5, 3); px(27, 20, 5, 3);
  } else if (genes.accessories === 'round_glasses') {
    set('#78716c');
    px(16, 19, 5, 1); px(16, 23, 5, 1);
    px(15, 20, 1, 3); px(21, 20, 1, 3);
    px(27, 19, 5, 1); px(27, 23, 5, 1);
    px(26, 20, 1, 3); px(32, 20, 1, 3);
    px(22, 21, 4, 1);
    px(14, 21, 1, 1); px(33, 21, 1, 1);
    ctx.fillStyle = 'rgba(210, 235, 255, 0.24)';
    px(16, 20, 5, 3); px(27, 20, 5, 3);
  } else if (genes.accessories === 'band') {
    const bandColor = kitAccent === '#ffffff' || kitAccent === '#f2f2f2' ? '#f8fafc' : kitAccent;
    set(bandColor);
    px(15, 14, 18, 2);
    set(shadeHex(bandColor, -35));
    px(15, 16, 18, 1);
  } else if (genes.accessories === 'hairtie' && style !== 'bald' && style !== 'buzz') {
    set('#38bdf8');
    px(15, 13, 18, 1);
  }
}

/**
 * 48x54 バスト立ち絵の指定位置（32x32換算 ox, oy）へ 48x48 高精細頭部レイヤーを描画
 */
function drawScaledHeadForBust(ctx, ox32, oy32, genes, hair, age, kitAccent, isBust, isBackHair = false, extraLongBottom = false) {
  ctx.save();
  ctx.scale(2 / 3, 2 / 3);
  const ox48 = ox32 * 1.5;
  const oy48 = oy32 * 1.5;
  if (isBackHair) {
    drawPixelAvatarBackHair(ctx, ox48, oy48, genes, hair, extraLongBottom);
  } else {
    drawPixelAvatarFaceAndHairLayers(ctx, ox48, oy48, genes, hair, age, kitAccent, isBust);
  }
  ctx.restore();
}

/**
 * 秘書立ち絵バストアップ（48x54px透過グリッド）を描画
 */
function drawSecretaryBustOnContext(ctx, secretary) {
  const genes = ensurePlayerAvatarData(secretary);
  const skin = findSkinPalette(genes.skinColor);
  const age = secretary.age || 27;
  let hair = findHairPalette(genes.hairColor);
  if (age >= 34) hair = findHairPalette('grey');
  const kit = Array.isArray(secretary.kitColors) && secretary.kitColors.length >= 2
    ? secretary.kitColors
    : ['#1e293b', '#38bdf8'];
  const [kitMain, kitAccent] = kit;

  const px = (x, y, w = 1, h = 1) => ctx.fillRect(x, y, w, h);
  const set = (c) => { ctx.fillStyle = c; };

  ctx.clearRect(0, 0, 48, 54);

  const ox = 8;
  const oy = 1;

  // 1. 後ろ髪（肩にかかるボブ・ロング表現）
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, kitAccent, true, true, true);

  // 2. 首と鎖骨周辺の陰影
  set(skin.base);
  px(ox + 13, oy + 22, 6, 6);
  set(skin.shadow);
  px(ox + 13, oy + 22, 6, 2);
  px(ox + 13, oy + 24, 1, 3);
  px(ox + 18, oy + 24, 1, 3);

  // 3. ジャケット胴体・テーラードシルエット
  set(kitMain);
  px(17, 27, 14, 1);
  px(15, 28, 18, 1);
  px(13, 29, 22, 2);
  px(12, 31, 24, 4);
  px(13, 35, 22, 19);

  // 左右輪郭の陰影とハイライト
  set(shadeHex(kitMain, -28));
  px(30, 30, 5, 24);
  px(12, 31, 2, 23);
  set(shadeHex(kitMain, 18));
  px(15, 28, 3, 1);
  px(30, 28, 3, 1);

  // 4. 白ブラウス／シャツＶゾーンと襟ラペル
  set('#f8fafc');
  px(20, 27, 8, 2);
  px(21, 29, 6, 3);
  px(22, 32, 4, 3);
  px(23, 35, 2, 3);
  set('#cbd5e1');
  px(21, 29, 1, 2);
  px(26, 29, 1, 2);

  // ラペルライン
  set(shadeHex(kitMain, 24));
  px(18, 27, 2, 3); px(28, 27, 2, 3);
  px(19, 30, 2, 3); px(27, 30, 2, 3);
  px(20, 33, 2, 3); px(26, 33, 2, 3);
  px(21, 36, 2, 2); px(25, 36, 2, 2);

  // 金パイピング＆ボタン装飾
  set('#fbbf24');
  px(23, 41, 2, 2);
  px(23, 47, 2, 2);

  // 5. リボンタイ（女性秘書）またはネクタイ（男性秘書）
  if (genes.isFemale) {
    const bowMain = '#fbbf24';
    const bowShadow = '#d97706';
    set(bowMain);
    px(20, 28, 3, 2);
    px(25, 28, 3, 2);
    px(21, 30, 2, 2);
    px(25, 30, 2, 2);
    set(bowShadow);
    px(23, 28, 2, 2);
    px(21, 31, 1, 1);
    px(26, 31, 1, 1);
  } else {
    set(shadeHex(kitAccent, -20));
    px(23, 27, 2, 2);
    set(kitAccent);
    px(23, 29, 2, 8);
  }

  // 6. 左腕と小物アイテム（コーヒーカップ / 戦術タブレット / 書類ファイル）
  set(kitMain);
  px(10, 31, 4, 10);
  px(11, 40, 8, 4);
  set(shadeHex(kitMain, 14));
  px(11, 31, 1, 8);
  set('#f8fafc');
  px(16, 40, 1, 4); // シャツ袖口

  // 左手
  set(skin.base);
  px(16, 39, 3, 3);
  set(skin.shadow);
  px(17, 41, 2, 1);

  if (secretary.id === 'sec_elena') {
    // ピッチグリーン発光ライン入り戦術タブレット
    set('#334155');
    px(11, 33, 7, 8);
    set('#0f172a');
    px(12, 34, 5, 6);
    set('#2ecc71');
    px(13, 35, 3, 1);
    px(13, 37, 2, 1);
    px(13, 39, 3, 1);
  } else if (secretary.id === 'sec_arthur') {
    // 理事会用レザーバインダー
    set('#78350f');
    px(11, 34, 7, 8);
    set('#f59e0b');
    px(14, 34, 2, 1);
    set('#f8fafc');
    px(12, 35, 5, 1);
  } else {
    // ブリーフィングの湯気立つカップ
    set('#f8fafc');
    px(12, 33, 5, 7);
    set('#cbd5e1');
    px(11, 31, 7, 1);
    px(12, 32, 5, 1);
    set('#92400e');
    px(12, 35, 5, 3);
    set('#38bdf8');
    px(14, 36, 1, 1);
    // 湯気
    ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
    px(13, 29, 1, 1);
    px(15, 27, 1, 2);
    px(14, 25, 1, 1);
  }

  // 7. 頭部・表情・前髪・眼鏡
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, kitAccent, true, false, false);
}

/**
 * 監督立ち絵バストアップ（48x54px透過グリッド）を描画
 */
function drawManagerBustOnContext(ctx, manager, club = null) {
  const genes = ensurePlayerAvatarData(manager);
  const skin = findSkinPalette(genes.skinColor);
  const age = manager.age || 50;
  let hair = findHairPalette(genes.hairColor);
  if (age >= 48 && hair.key !== 'blond' && hair.key !== 'platinum') hair = findHairPalette('grey');
  const clubColors = club ? [club.primaryColor || '#2ecc71', club.secondaryColor || '#38bdf8'] : ['#2ecc71', '#38bdf8'];
  const suitMain = '#1e293b';
  const tieColor = clubColors[0] === '#1e293b' ? '#2ecc71' : clubColors[0];

  const px = (x, y, w = 1, h = 1) => ctx.fillRect(x, y, w, h);
  const set = (c) => { ctx.fillStyle = c; };

  ctx.clearRect(0, 0, 48, 54);
  const ox = 8;
  const oy = 1;

  // 1. 後ろ髪
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, tieColor, true, true, true);

  // 2. 首
  set(skin.base);
  px(ox + 13, oy + 22, 6, 6);
  set(skin.shadow);
  px(ox + 13, oy + 22, 6, 2);

  // 3. スーツ胴体（肩幅広めの監督ジャケット）
  set(suitMain);
  px(16, 27, 16, 1);
  px(14, 28, 20, 1);
  px(12, 29, 24, 3);
  px(11, 32, 26, 22);
  set('#0f172a');
  px(31, 30, 5, 24);
  px(11, 32, 2, 22);
  set('#334155');
  px(14, 28, 4, 1);
  px(30, 28, 4, 1);

  // 4. 白ワイシャツ＆ネクタイ（クラブカラー）
  set('#f8fafc');
  px(20, 27, 8, 2);
  px(21, 29, 6, 3);
  px(22, 32, 4, 5);
  set(tieColor);
  px(23, 28, 2, 10);
  set(shadeHex(tieColor, -25));
  px(23, 37, 2, 2);

  // 5. ラペルライン
  set('#334155');
  px(18, 27, 2, 3); px(28, 27, 2, 3);
  px(19, 30, 2, 3); px(27, 30, 2, 3);
  px(20, 33, 2, 3); px(26, 33, 2, 3);

  // 6. 左腕と戦術ボードバインダー
  set(suitMain);
  px(9, 31, 4, 10);
  px(10, 40, 8, 4);
  set('#f8fafc');
  px(16, 40, 1, 4);
  set(skin.base);
  px(16, 39, 3, 3);
  set('#0f172a');
  px(11, 33, 8, 9);
  set('#14532d');
  px(12, 34, 6, 7);
  set('#4ade80');
  px(13, 36, 4, 1);
  px(14, 38, 1, 2);
  px(16, 35, 1, 2);

  // 7. 頭部・表情
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, tieColor, true, false, false);
}

/**
 * 選手立ち絵バストアップ（48x54px透過グリッド：クラブユニフォーム着用）を描画
 */
function drawPlayerBustOnContext(ctx, player, club = null) {
  const genes = ensurePlayerAvatarData(player);
  const skin = findSkinPalette(genes.skinColor);
  const age = player.age || 24;
  let hair = findHairPalette(genes.hairColor);
  if (age >= 34) hair = findHairPalette('grey');
  const kit = getAvatarKitColors(player, club);
  const kitMain = kit[0] || '#2ecc71';
  const kitSub = kit[1] || '#ffffff';
  const kitPat = kit[2] || '';
  const kitShadow = shadeHex(kitMain, -28);
  const kitLight = shadeHex(kitMain, 18);

  const px = (x, y, w = 1, h = 1) => ctx.fillRect(x, y, w, h);
  const set = (c) => { ctx.fillStyle = c; };

  ctx.clearRect(0, 0, 48, 54);
  const ox = 8;
  const oy = 1;

  // 1. 後ろ髪
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, kitMain, false, true, false);

  // 2. 首
  set(skin.base);
  px(ox + 13, oy + 22, 6, 6);
  set(skin.shadow);
  px(ox + 13, oy + 22, 6, 2);

  // 3. アスリート体型ユニフォーム胴体・両腕
  set(kitMain);
  px(15, 27, 18, 1);
  px(13, 28, 22, 2);
  px(11, 30, 26, 24);
  set(kitShadow);
  px(11, 32, 3, 22);
  px(34, 30, 3, 24);
  set(kitLight);
  px(15, 28, 4, 1);
  px(29, 28, 4, 1);

  // 4. ユニフォームカラーデザイン（カスタム柄連動＋襟＋袖トリム）
  set(kitSub);
  px(19, 27, 10, 2);
  px(20, 29, 8, 1);
  px(22, 30, 4, 2);
  if (kitPat === 'stripes-vertical' || kitPat === 'pinstripes' || kitPat === 'royal-stripes') {
    for (const sx of [14, 20, 26, 32]) px(sx, 31, kitPat === 'pinstripes' ? 1 : 2, 23);
  } else if (kitPat === 'hoops' || kitPat === 'chest-band') {
    px(11, 35, 26, 3);
    if (kitPat === 'hoops') px(11, 44, 26, 3);
  } else if (kitPat === 'split-vertical' || kitPat === 'quarters') {
    px(24, 30, 13, 24);
  } else if (kitPat === 'halves-horizontal') {
    px(11, 42, 26, 12);
  } else if (kitPat === 'sash-diagonal' || kitPat === 'dual-sash' || kitPat === 'lightning') {
    px(14, 30, 4, 5); px(18, 35, 4, 5); px(22, 40, 4, 5); px(26, 45, 4, 9);
  } else if (kitPat === 'solid') {
    // 無地時は襟と袖トリムのみ強調
  } else {
    px(21, 32, 6, 22); // センターアクセント
  }
  px(11, 41, 3, 2); // 左袖ライン
  px(34, 41, 3, 2); // 右袖ライン

  // 首元の肌Vゾーン
  set(skin.base);
  px(21, 27, 6, 2);
  px(22, 29, 4, 1);

  // 左胸エンブレムワンポイント
  set('#fbbf24');
  px(28, 33, 3, 3);
  set(kitShadow);
  px(29, 34, 1, 1);

  // 腕（ユニフォーム半袖＋腕）
  set(kitMain);
  px(10, 32, 2, 10);
  px(36, 32, 2, 10);
  set(skin.base);
  px(9, 42, 3, 5);
  px(36, 42, 3, 5);
  set(kitSub);
  px(10, 35, 3, 2);

  // 5. 頭部・表情
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, kitMain, false, false, false);
}

/**
 * コーチ立ち絵バストアップ（48x54px透過グリッド：専門トラックスーツ＋ホイッスル）を描画
 */
function drawCoachBustOnContext(ctx, coach, club = null) {
  const genes = ensurePlayerAvatarData(coach);
  const skin = findSkinPalette(genes.skinColor);
  const age = coach.age || 46;
  let hair = findHairPalette(genes.hairColor);
  if (age >= 50 && hair.key !== 'blond' && hair.key !== 'platinum') hair = findHairPalette('grey');
  const kit = getCoachKitColors(coach.category);
  const trackMain = kit[0] || '#2c3e50';
  const trackAccent = kit[1] || '#ffffff';
  const trackShadow = shadeHex(trackMain, -28);
  const trackLight = shadeHex(trackMain, 18);

  const px = (x, y, w = 1, h = 1) => ctx.fillRect(x, y, w, h);
  const set = (c) => { ctx.fillStyle = c; };

  ctx.clearRect(0, 0, 48, 54);
  const ox = 8;
  const oy = 1;

  // 1. 後ろ髪
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, trackAccent, true, true, true);

  // 2. 首
  set(skin.base);
  px(ox + 13, oy + 22, 6, 6);
  set(skin.shadow);
  px(ox + 13, oy + 22, 6, 2);

  // 3. トラックスーツ胴体
  set(trackMain);
  px(15, 27, 18, 1);
  px(13, 28, 22, 2);
  px(11, 30, 26, 24);
  set(trackShadow);
  px(11, 32, 3, 22);
  px(33, 30, 4, 24);

  // スタンドカラー＋センタージップ＋肩ライン
  set(trackLight);
  px(19, 26, 10, 3);
  px(14, 28, 4, 1);
  px(30, 28, 4, 1);
  set('#0f172a');
  px(21, 27, 6, 2);
  set(trackAccent);
  px(23, 29, 2, 25); // センタージップライン
  px(13, 30, 3, 1);
  px(32, 30, 3, 1);

  // 首掛けストラップ＆銀ホイッスル
  set('#0f172a');
  px(20, 27, 1, 7);
  px(27, 27, 1, 7);
  px(21, 34, 6, 2);
  set('#cbd5e1');
  px(22, 36, 4, 3);
  set('#94a3b8');
  px(25, 37, 2, 1);

  // 左手の戦術ストップウォッチ／メモ
  set(trackMain);
  px(9, 32, 4, 9);
  px(10, 40, 7, 4);
  set(skin.base);
  px(15, 39, 3, 3);
  set('#1e293b');
  px(11, 34, 5, 6);
  set('#38bdf8');
  px(12, 35, 3, 3);

  // 4. 頭部・表情
  drawScaledHeadForBust(ctx, ox, oy, genes, hair, age, trackAccent, true, false, false);
}

// ---------------------------------------------------------------------------
// インメモリ 48x48 マスターCanvas & DataURL キャッシュ
// ---------------------------------------------------------------------------
const PLAYER_AVATAR_CANVAS_CACHE = new Map();
const PLAYER_AVATAR_CACHE = new Map();
const _IS_MOBILE_AVATAR_ENV = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
const PLAYER_AVATAR_CACHE_LIMIT = _IS_MOBILE_AVATAR_ENV ? 360 : 1500;
const PLAYER_AVATAR_LOOKUP = new Map();
let sharedAvatarCanvas = null;

function resolveAvatarRoleType(player) {
  if (player && player.isSecretary) return 'secretary';
  if (player && player.isManager) return 'manager';
  if (player && player.isCoach) return 'coach';
  return 'player';
}

function getAvatarCacheKey(genes, kit, age, roleType = 'player') {
  const ageBand = age >= 34 ? 'g' : age >= 31 ? 's' : age >= 28 ? 'm' : 'y';
  return [
    'v4',
    genes.skinColor, genes.hairStyle, genes.hairColor, genes.facialHair,
    genes.accessories, genes.eyeVariant, genes.eyeColor || 'dark',
    genes.faceShape || 'oval', genes.browStyle || 'normal',
    genes.noseStyle || 'standard', genes.mouthStyle || 'neutral',
    genes.faceMark || 'none', genes.earAccessory || 'none',
    kit[0], kit[1], kit[2] || 'auto', kit[3] || '', ageBand, roleType, genes.isFemale ? 'f' : 'm'
  ].join('|');
}

function clearAvatarCache() {
  PLAYER_AVATAR_CANVAS_CACHE.clear();
  PLAYER_AVATAR_CACHE.clear();
  PLAYER_AVATAR_LOOKUP.clear();
}

function getOrCreateMasterAvatarCanvas(genes, age, kit, roleType = 'player') {
  const key = getAvatarCacheKey(genes, kit, age, roleType);
  const cached = PLAYER_AVATAR_CANVAS_CACHE.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return null;
  const master = document.createElement('canvas');
  master.width = 48;
  master.height = 48;
  const mctx = master.getContext('2d');
  mctx.imageSmoothingEnabled = false;
  drawPixelAvatarOnContext(mctx, genes, age, kit, roleType);

  if (PLAYER_AVATAR_CANVAS_CACHE.size >= PLAYER_AVATAR_CACHE_LIMIT) {
    PLAYER_AVATAR_CANVAS_CACHE.delete(PLAYER_AVATAR_CANVAS_CACHE.keys().next().value);
  }
  PLAYER_AVATAR_CANVAS_CACHE.set(key, master);
  return master;
}

/**
 * 選手のアバターを指定Canvas（48x48 / 64x64 / 96x96 等）に鮮明描画
 * @param {object} player
 * @param {HTMLCanvasElement} canvas
 * @param {object} [club] 所属クラブ（省略時は自動検索）
 */
function generatePlayerAvatar(player, canvas, club = null) {
  if (!player || !canvas || !canvas.getContext) return;
  const genes = ensurePlayerAvatarData(player);
  const kit = getAvatarKitColors(player, club);
  genes.jerseyColor = kit[0];
  const age = player.age || 25;
  const roleType = resolveAvatarRoleType(player);

  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;

  const master = getOrCreateMasterAvatarCanvas(genes, age, kit, roleType);
  if (master) {
    ctx.drawImage(master, 0, 0, canvas.width, canvas.height);
  } else {
    const scale = canvas.width / 48;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawPixelAvatarOnContext(ctx, genes, age, kit, roleType);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

function getPlayerAvatarDataUrl(player, club = null, pixelSize = 48) {
  const genes = ensurePlayerAvatarData(player);
  const kit = getAvatarKitColors(player, club);
  const age = player.age || 25;
  const roleType = resolveAvatarRoleType(player);
  const key = `${getAvatarCacheKey(genes, kit, age, roleType)}|${pixelSize}`;

  const cached = PLAYER_AVATAR_CACHE.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  if (!sharedAvatarCanvas) sharedAvatarCanvas = document.createElement('canvas');
  sharedAvatarCanvas.width = pixelSize;
  sharedAvatarCanvas.height = pixelSize;
  generatePlayerAvatar(player, sharedAvatarCanvas, club);
  const url = sharedAvatarCanvas.toDataURL('image/png');

  if (PLAYER_AVATAR_CACHE.size >= PLAYER_AVATAR_CACHE_LIMIT) {
    PLAYER_AVATAR_CACHE.delete(PLAYER_AVATAR_CACHE.keys().next().value);
  }
  PLAYER_AVATAR_CACHE.set(key, url);
  return url;
}

/**
 * innerHTML 用のアバター <canvas> タグを生成（内部解像度 48x48px でクッキリ描画）
 * @param {object} player
 * @param {object} [club]
 * @param {string} [extraClass] 'pitch-node-avatar' | 'bench-sub-avatar' | 'table-avatar' など
 * @param {number} [canvasSize=48]
 */
function getPlayerAvatarHtml(player, club = null, extraClass = 'avatar-sm', canvasSize = 48) {
  if (!player) return '';
  try {
    if (player.id !== undefined && player.id !== null) {
      const pidKey = String(player.id);
      if (!PLAYER_AVATAR_LOOKUP.has(pidKey) && PLAYER_AVATAR_LOOKUP.size >= PLAYER_AVATAR_CACHE_LIMIT) {
        PLAYER_AVATAR_LOOKUP.delete(PLAYER_AVATAR_LOOKUP.keys().next().value);
      }
      PLAYER_AVATAR_LOOKUP.set(pidKey, { player, club });
    }
    const url = getPlayerAvatarDataUrl(player, club, canvasSize);
    const bgStyle = url ? ` style="background-image:url('${url}');background-size:100% 100%;"` : '';
    const pidAttr = player.id !== undefined && player.id !== null ? ` data-avatar-pid="${player.id}"` : '';
    return `<canvas class="player-avatar ${extraClass}" width="${canvasSize}" height="${canvasSize}"${pidAttr}${bgStyle} aria-hidden="true"></canvas>`;
  } catch (e) {
    return '';
  }
}

/**
 * DOM内の <canvas class="player-avatar"> に2Dコンテキスト描画を反映
 */
function renderAvatarCanvases(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const canvases = root.querySelectorAll('canvas.player-avatar[data-avatar-pid]');
  canvases.forEach(cv => {
    const pid = cv.getAttribute('data-avatar-pid');
    const entry = PLAYER_AVATAR_LOOKUP.get(String(pid));
    if (entry && entry.player) {
      if (entry.isBust) {
        if (entry.bustRole === 'manager') {
          generateManagerBust(entry.player, cv, entry.club);
        } else if (entry.bustRole === 'player') {
          generatePlayerBust(entry.player, cv, entry.club);
        } else if (entry.bustRole === 'coach') {
          generateCoachBust(entry.player, cv, entry.club);
        } else {
          generateSecretaryBust(entry.player, cv);
        }
      } else {
        generatePlayerAvatar(entry.player, cv, entry.club);
      }
    }
  });
}

/**
 * 監督アバターの生成（シックなスーツ姿のドット絵）
 */
function generateManagerAvatar(manager, targetCanvas = null, canvasSize = 48) {
  if (!manager) return null;
  const age = manager.age || 50;
  const nat = manager.nationality || 'England';
  if (!manager.avatarData && typeof generateAvatarData === 'function') {
    manager.avatarData = generateAvatarData(nat, age);
    if (manager.avatarData) {
      if (Math.random() < 0.6) manager.avatarData.facialHair = 'beard';
      if (Math.random() < 0.4) manager.avatarData.accessories = 'glasses';
    }
  }
  const suitKit = ['#222a35', '#ffffff']; // シックなダークスーツ＆ホワイトシャツ
  return generatePlayerAvatar({ ...manager, isManager: true }, targetCanvas, { kitColors: suitKit }, canvasSize);
}

function getManagerAvatarHtml(manager, extraClass = 'avatar-sm', canvasSize = 48) {
  if (!manager) return '';
  const suitKit = ['#222a35', '#ffffff'];
  return getPlayerAvatarHtml({ ...manager, id: manager.id || `mgr_${manager.name || 'x'}`, isManager: true }, { kitColors: suitKit }, extraClass, canvasSize);
}

/**
 * 代理人アバターの生成（タイプ別スーツ＋タイのドット絵）
 */
function getAgentAvatarHtml(agent, extraClass = 'avatar-sm', canvasSize = 44) {
  if (!agent) return '';
  const kitMap = {
    super: ['#1c1f26', '#f59e0b'],
    balanced: ['#1f2937', '#e5e7eb'],
    career: ['#172a26', '#2ecc71'],
    loyal: ['#1e2636', '#38bdf8']
  };
  const suitKit = kitMap[agent.type] || ['#222a35', '#e5e7eb'];
  return getPlayerAvatarHtml(
    {
      id: `agent_${agent.id || agent.name || 'x'}`,
      name: agent.name || 'Agent',
      nationality: agent.nationality || 'England',
      age: agent.age || 44,
      avatarData: agent.avatarData || null,
      isManager: true
    },
    { kitColors: suitKit },
    extraClass,
    canvasSize
  );
}

/**
 * コーチ陣アバターの生成（専門カテゴリ別トラックスーツのドット絵）
 */
function getCoachKitColors(category) {
  switch (category) {
    case 'attacking': return ['#8b2626', '#ffffff'];
    case 'defending': return ['#1b3b6f', '#ffffff'];
    case 'goalkeeping': return ['#1e5f38', '#ffffff'];
    case 'fitness': return ['#5a4220', '#f5a623'];
    default: return ['#2c3e50', '#ffffff'];
  }
}

function generateCoachAvatar(coach, targetCanvas = null, canvasSize = 48) {
  if (!coach) return null;
  const age = coach.age || 48;
  const nat = coach.nationality || 'England';
  if (!coach.avatarData && typeof generateAvatarData === 'function') {
    coach.avatarData = generateAvatarData(nat, age);
    if (coach.avatarData) {
      if (Math.random() < 0.5) coach.avatarData.facialHair = 'beard';
      if (Math.random() < 0.3) coach.avatarData.accessories = 'glasses';
    }
  }
  const kit = getCoachKitColors(coach.category);
  return generatePlayerAvatar({ ...coach, isCoach: true }, targetCanvas, { kitColors: kit }, canvasSize);
}

function getCoachAvatarHtml(coach, extraClass = 'avatar-sm', canvasSize = 48) {
  if (!coach) return '';
  const kit = getCoachKitColors(coach.category);
  return getPlayerAvatarHtml({ ...coach, id: coach.id || `coach_${coach.name || 'x'}`, isCoach: true }, { kitColors: kit }, extraClass, canvasSize);
}

/**
 * 秘書役アバターの生成（オフィスジャケットのドット絵）
 */
function generateSecretaryAvatar(secretary, targetCanvas = null, canvasSize = 48) {
  if (!secretary) return null;
  const kit = Array.isArray(secretary.kitColors) && secretary.kitColors.length >= 2
    ? secretary.kitColors
    : ['#1e293b', '#38bdf8'];
  return generatePlayerAvatar({ ...secretary, isSecretary: true }, targetCanvas, { kitColors: kit }, canvasSize);
}

const SECRETARY_PORTRAIT_IDS = ['sec_claire', 'sec_elena', 'sec_arthur'];

function getSecretaryPortraitSrc(secretary) {
  const id = secretary && secretary.id;
  return SECRETARY_PORTRAIT_IDS.includes(id) ? `assets/images/secretaries/${id}.webp` : '';
}

function getSecretaryAvatarHtml(secretary, extraClass = 'avatar-md', canvasSize = 48) {
  if (!secretary) return '';
  const portraitSrc = getSecretaryPortraitSrc(secretary);
  if (portraitSrc) {
    return `<img class="player-avatar secretary-portrait-img secretary-portrait-icon ${extraClass}" src="${portraitSrc}" width="${canvasSize}" height="${canvasSize}" alt="${secretary.name || ''}" decoding="async" />`;
  }
  const kit = Array.isArray(secretary.kitColors) && secretary.kitColors.length >= 2
    ? secretary.kitColors
    : ['#1e293b', '#38bdf8'];
  return getPlayerAvatarHtml(
    { ...secretary, id: secretary.id || `sec_${secretary.name || 'x'}`, isSecretary: true },
    { kitColors: kit },
    extraClass,
    canvasSize
  );
}

function generateSecretaryBust(secretary, canvas) {
  if (!secretary || !canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const sx = canvas.width / 48;
  const sy = canvas.height / 54;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  drawSecretaryBustOnContext(ctx, secretary);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function renderBustOnCanvas(person, canvas, club, drawFn) {
  if (!person || !canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const sx = canvas.width / 48;
  const sy = canvas.height / 54;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  drawFn(ctx, person, club);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function generateManagerBust(manager, canvas, club = null) {
  renderBustOnCanvas(manager, canvas, club, drawManagerBustOnContext);
}

function generatePlayerBust(player, canvas, club = null) {
  renderBustOnCanvas(player, canvas, club, drawPlayerBustOnContext);
}

function generateCoachBust(coach, canvas, club = null) {
  renderBustOnCanvas(coach, canvas, club, drawCoachBustOnContext);
}

function buildRoleBustHtml(person, bustRole, club, drawFn, fallbackHtmlFn, extraClass = 'secretary-bust-canvas') {
  if (!person) return '';
  try {
    const pid = String(person.id || `${bustRole}_bust_${person.name || 'x'}`);
    PLAYER_AVATAR_LOOKUP.set(pid, { player: person, club, isBust: true, bustRole });
    let url = '';
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 144;
      c.height = 162;
      renderBustOnCanvas(person, c, club, drawFn);
      url = c.toDataURL('image/png');
    }
    const bgStyle = url ? ` style="background-image:url('${url}');background-size:100% 100%;"` : '';
    return `<canvas class="player-avatar ${extraClass}" width="144" height="162" data-avatar-pid="${pid}"${bgStyle} aria-hidden="true"></canvas>`;
  } catch (e) {
    return typeof fallbackHtmlFn === 'function' ? fallbackHtmlFn() : '';
  }
}

function getManagerBustHtml(manager, club = null, extraClass = 'secretary-bust-canvas') {
  return buildRoleBustHtml(manager, 'manager', club, drawManagerBustOnContext, () => getManagerAvatarHtml(manager, 'avatar-md', 64), extraClass);
}

function getPlayerBustHtml(player, club = null, extraClass = 'secretary-bust-canvas') {
  return buildRoleBustHtml(player, 'player', club, drawPlayerBustOnContext, () => getPlayerAvatarHtml(player, club, 'avatar-md', 64), extraClass);
}

function getCoachBustHtml(coach, club = null, extraClass = 'secretary-bust-canvas') {
  return buildRoleBustHtml(coach, 'coach', club, drawCoachBustOnContext, () => getCoachAvatarHtml(coach, 'avatar-md', 64), extraClass);
}

function getSecretaryBustDataUrl(secretary, width = 144, height = 162) {
  if (!secretary) return '';
  const key = `bust|${secretary.id || secretary.name}|${width}x${height}`;
  const cached = PLAYER_AVATAR_CACHE.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  generateSecretaryBust(secretary, c);
  const url = c.toDataURL('image/png');
  PLAYER_AVATAR_CACHE.set(key, url);
  return url;
}

function getSecretaryBustHtml(secretary, extraClass = 'secretary-bust-canvas') {
  if (!secretary) return '';
  const portraitSrc = getSecretaryPortraitSrc(secretary);
  if (portraitSrc) {
    return `<img class="player-avatar secretary-portrait-img secretary-portrait-bust ${extraClass}" src="${portraitSrc}" width="144" height="162" alt="${secretary.name || ''}" decoding="async" />`;
  }
  try {
    const bustKey = `sec_bust_${secretary.id || secretary.name || 'x'}`;
    PLAYER_AVATAR_LOOKUP.set(bustKey, { player: secretary, club: null, isBust: true });
    const w = 144;
    const h = 162;
    const url = getSecretaryBustDataUrl(secretary, w, h);
    const bgStyle = url ? ` style="background-image:url('${url}');background-size:100% 100%;"` : '';
    return `<canvas class="player-avatar ${extraClass}" width="${w}" height="${h}" data-avatar-pid="${bustKey}"${bgStyle} aria-hidden="true"></canvas>`;
  } catch (e) {
    return '';
  }
}

/**
 * スタジアム建築イラストSVGを生成する（クラブカラー・改修Lv反映）
 */
const STADIUM_IMAGE_IDS = ['community_park', 'borough_ground', 'county_arena', 'heritage_ground', 'compact_fortress', 'modern_bowl', 'sky_arch_dome', 'grand_cathedral'];

// 画像の先読み：再描画のたびに新規ロード・デコードが走ってちらつくのを防ぐ
const PRELOADED_IMAGE_REFS = [];
function getPreloadImagePaths() {
  const paths = [];
  ['stadium', 'training', 'scouting'].forEach(key => {
    [1, 2, 3].forEach(tier => paths.push(`assets/images/facilities/${key}_t${tier}.webp`));
  });
  STADIUM_IMAGE_IDS.forEach(id => paths.push(`assets/images/stadiums/${id}.webp`));
  SECRETARY_PORTRAIT_IDS.forEach(id => paths.push(`assets/images/secretaries/${id}.webp`));
  [
    'cin_signing_bg',
    'cin_trophy_bg',
    'cin_deadline_bg',
    'cin_tunnel_bg',
    'event_medical',
    'event_boardroom',
  ].forEach(id => paths.push(`assets/images/ui/${id}.webp`));
  return paths;
}

function preloadGameImages() {
  if (typeof Image === 'undefined' || PRELOADED_IMAGE_REFS.length > 0) return;
  const paths = getPreloadImagePaths();
  let idx = 0;
  const loadBatch = () => {
    const end = Math.min(paths.length, idx + 4);
    for (; idx < end; idx++) {
      const img = new Image();
      img.decoding = 'async';
      img.src = paths[idx];
      PRELOADED_IMAGE_REFS.push(img);
    }
    if (idx < paths.length) {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(loadBatch, { timeout: 1500 });
      } else {
        setTimeout(loadBatch, 250);
      }
    }
  };
  setTimeout(loadBatch, 800);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', preloadGameImages);
  } else {
    preloadGameImages();
  }
}

function getStadiumIllustrationSvg(stadiumId = 'heritage_ground', club = null, stadiumLv = 1, compact = false) {
  if (STADIUM_IMAGE_IDS.includes(stadiumId)) {
    return `<img class="commercial-stadium-svg commercial-stadium-img ${compact ? 'is-compact' : ''}" src="assets/images/stadiums/${stadiumId}.webp" width="800" height="450" alt="スタジアム外観" decoding="sync" />`;
  }
  const safeHex = (val, fallback) => (/^#[0-9a-fA-F]{3,8}$/.test(String(val || '').trim()) ? String(val).trim() : fallback);
  const primary = safeHex(club && club.primaryColor, '#2ecc71');
  const secondary = safeHex(club && club.secondaryColor, '#f1c40f');
  const lv = Math.max(1, Math.min(5, Number(stadiumLv || 1)));
  const uid = `st_${String(stadiumId || 'heritage_ground').replace(/[^a-z0-9_]/gi, '')}_${compact ? 's' : 'l'}`;

  let architecture = '';
  if (stadiumId === 'community_park') {
    architecture = `
      <!-- 地域密着グラウンド：小型角柱照明＋低層木造＆鉄骨メインスタンド＋芝生バンク -->
      <line x1="68" y1="52" x2="68" y2="96" stroke="#7d8590" stroke-width="2"/>
      <rect x="61" y="46" width="14" height="6" fill="#cfd8dc"/>
      <rect x="63" y="48" width="10" height="3" fill="#fff8e1"/>
      <line x1="292" y1="52" x2="292" y2="96" stroke="#7d8590" stroke-width="2"/>
      <rect x="285" y="46" width="14" height="6" fill="#cfd8dc"/>
      <rect x="287" y="48" width="10" height="3" fill="#fff8e1"/>
      <!-- 周辺樹木シルエット（パーク感） -->
      <ellipse cx="44" cy="116" rx="18" ry="12" fill="#1d3527" opacity="0.85"/>
      <ellipse cx="316" cy="116" rx="18" ry="12" fill="#1d3527" opacity="0.85"/>
      <!-- 低層ローカルスタンド -->
      <polygon points="82,92 180,82 278,92" fill="#3a434d" stroke="#5a6570" stroke-width="1.2"/>
      <rect x="86" y="92" width="188" height="36" fill="#232930" stroke="#3c444d" stroke-width="1.2"/>
      <rect x="86" y="92" width="188" height="5" fill="${primary}"/>
      <rect x="96" y="102" width="168" height="14" fill="#171b1f"/>
      <rect x="100" y="105" width="160" height="4" fill="${primary}" opacity="0.85"/>
      <rect x="100" y="111" width="160" height="2.5" fill="${secondary}" opacity="0.75"/>
      <!-- ピッチ脇白柵＆ゲート -->
      <rect x="52" y="118" width="256" height="10" fill="#1c2126"/>
      <rect x="164" y="118" width="32" height="10" fill="#121619"/>
    `;
  } else if (stadiumId === 'borough_ground') {
    architecture = `
      <!-- 4面屋根付きテラス：細身トラス4灯＋水平庇スタンド -->
      <line x1="48" y1="40" x2="48" y2="84" stroke="#8a949e" stroke-width="2"/>
      <rect x="40" y="34" width="16" height="7" fill="#d0d7de"/>
      <rect x="42" y="36" width="12" height="3" fill="#fff8e1"/>
      <line x1="312" y1="40" x2="312" y2="84" stroke="#8a949e" stroke-width="2"/>
      <rect x="304" y="34" width="16" height="7" fill="#d0d7de"/>
      <rect x="306" y="36" width="12" height="3" fill="#fff8e1"/>
      <!-- テラス平屋根とサイド棟 -->
      <rect x="52" y="70" width="256" height="8" fill="#3c454f" stroke="#5d6874" stroke-width="1.2"/>
      <rect x="56" y="78" width="248" height="50" fill="#272e35" stroke="#424a53" stroke-width="1.2"/>
      <rect x="56" y="78" width="248" height="5" fill="${primary}"/>
      <rect x="66" y="88" width="228" height="18" fill="#161a1e"/>
      <rect x="70" y="92" width="220" height="6" fill="${primary}" opacity="0.85"/>
      <rect x="70" y="100" width="220" height="3" fill="${secondary}" opacity="0.8"/>
      <!-- 左右コーナースタンド＆入場ゲート -->
      <rect x="34" y="94" width="22" height="34" fill="#20262c" stroke="#384048" stroke-width="1"/>
      <rect x="304" y="94" width="22" height="34" fill="#20262c" stroke="#384048" stroke-width="1"/>
      <rect x="118" y="112" width="26" height="16" fill="#13171b"/>
      <rect x="216" y="112" width="26" height="16" fill="#13171b"/>
    `;
  } else if (stadiumId === 'county_arena') {
    architecture = `
      <!-- 地方中核スタジアム：弧状屋根庇＋1層＋中規模ホスピタリティ帯 -->
      <line x1="42" y1="36" x2="46" y2="80" stroke="#8a949e" stroke-width="2"/>
      <rect x="34" y="30" width="16" height="7" fill="#d8e0e6"/>
      <rect x="36" y="32" width="12" height="3" fill="#fff8e1"/>
      <line x1="318" y1="36" x2="314" y2="80" stroke="#8a949e" stroke-width="2"/>
      <rect x="310" y="30" width="16" height="7" fill="#d8e0e6"/>
      <rect x="312" y="32" width="12" height="3" fill="#fff8e1"/>
      <!-- 緩やかな曲線キャノピー -->
      <path d="M 38 78 Q 180 54 322 78 L 314 88 Q 180 68 46 88 Z" fill="#3a434c" stroke="#626e7a" stroke-width="1.3"/>
      <path d="M 46 79 Q 180 58 314 79" fill="none" stroke="${primary}" stroke-width="3"/>
      <!-- スタンド本体＆ガラス帯 -->
      <polygon points="36,128 48,86 312,86 324,128" fill="#242a30" stroke="#424b54" stroke-width="1.4"/>
      <rect x="70" y="91" width="220" height="8" fill="#1e2d3a" stroke="${secondary}" stroke-width="0.9"/>
      <rect x="52" y="103" width="256" height="15" fill="#161a1e"/>
      <rect x="56" y="107" width="248" height="5" fill="${primary}" opacity="0.88"/>
      <rect x="160" y="119" width="40" height="9" fill="#101417"/>
    `;
  } else if (stadiumId === 'compact_fortress') {
    architecture = `
      <!-- 四隅フラッドライト -->
      <line x1="34" y1="36" x2="34" y2="86" stroke="#7d8590" stroke-width="2.5"/>
      <rect x="24" y="28" width="20" height="9" fill="#cfd8dc"/>
      <rect x="26" y="30" width="16" height="5" fill="#fff8e1"/>
      <line x1="326" y1="36" x2="326" y2="86" stroke="#7d8590" stroke-width="2.5"/>
      <rect x="316" y="28" width="20" height="9" fill="#cfd8dc"/>
      <rect x="318" y="30" width="16" height="5" fill="#fff8e1"/>
      <!-- 急勾配要塞スタンド本体 -->
      <polygon points="22,126 42,60 318,60 338,126" fill="#2b3137" stroke="#444c56" stroke-width="1.5"/>
      <polygon points="42,60 56,50 304,50 318,60" fill="#3a424a"/>
      <rect x="52" y="54" width="256" height="4" fill="${primary}"/>
      <!-- 2層観客帯 -->
      <rect x="44" y="70" width="272" height="16" fill="#1b2024"/>
      <rect x="48" y="73" width="264" height="5" fill="${primary}" opacity="0.85"/>
      <rect x="48" y="80" width="264" height="3" fill="${secondary}" opacity="0.75"/>
      <rect x="38" y="92" width="284" height="18" fill="#161a1d"/>
      <rect x="42" y="96" width="276" height="6" fill="${primary}" opacity="0.9"/>
      <!-- 中央コンコース入口 -->
      <rect x="160" y="110" width="40" height="16" fill="#101417"/>
      <rect x="164" y="113" width="32" height="3" fill="${secondary}"/>
    `;
  } else if (stadiumId === 'modern_bowl') {
    architecture = `
      <!-- 流線型キャノピー屋根 -->
      <path d="M 24 88 Q 180 34 336 88 L 322 104 Q 180 62 38 104 Z" fill="#3b444d" stroke="#6c7883" stroke-width="1.5"/>
      <path d="M 38 86 Q 180 42 322 86" fill="none" stroke="${primary}" stroke-width="3.5"/>
      <path d="M 48 92 Q 180 50 312 92" fill="none" stroke="${secondary}" stroke-width="1.5" opacity="0.85"/>
      <!-- ボウル外壁とガラスコンコース -->
      <path d="M 32 98 Q 180 68 328 98 L 336 128 L 24 128 Z" fill="#23282e" stroke="#3c444d" stroke-width="1.5"/>
      <rect x="54" y="100" width="252" height="12" rx="3" fill="#2c3e50" opacity="0.85"/>
      <rect x="58" y="103" width="244" height="3" fill="#81d4fa" opacity="0.35"/>
      <rect x="64" y="116" width="232" height="8" fill="${primary}" opacity="0.65"/>
      <!-- 屋根裏ライトリング -->
      <line x1="78" y1="68" x2="282" y2="68" stroke="#fff8e1" stroke-width="2" stroke-dasharray="10 8" opacity="0.8"/>
    `;
  } else if (stadiumId === 'sky_arch_dome') {
    architecture = `
      <!-- 大アーチ鉄骨トラス -->
      <path d="M 20 124 Q 180 8 340 124" fill="none" stroke="#cfd8dc" stroke-width="5"/>
      <path d="M 28 124 Q 180 18 332 124" fill="none" stroke="${primary}" stroke-width="2"/>
      <!-- 半透明ガラスドーム屋根 -->
      <path d="M 34 94 Q 180 46 326 94 L 312 106 Q 180 70 48 106 Z" fill="#34495e" opacity="0.72" stroke="#85929e" stroke-width="1"/>
      <!-- スタンド＆VIPガラススカイボックス帯 -->
      <polygon points="28,128 48,88 312,88 332,128" fill="#21262b" stroke="#454f59" stroke-width="1.5"/>
      <rect x="66" y="92" width="228" height="10" fill="#151b21" stroke="${secondary}" stroke-width="1"/>
      <rect x="70" y="94" width="220" height="6" fill="${secondary}" opacity="0.35"/>
      <rect x="50" y="106" width="260" height="14" fill="#181c20"/>
      <rect x="54" y="110" width="252" height="5" fill="${primary}" opacity="0.85"/>
    `;
  } else if (stadiumId === 'grand_cathedral') {
    architecture = `
      <!-- シンボリック・ツインタワー照明 -->
      <rect x="44" y="24" width="12" height="82" fill="#394149" stroke="#626d78" stroke-width="1"/>
      <rect x="40" y="20" width="20" height="8" fill="#dfe6e9"/>
      <rect x="42" y="22" width="16" height="4" fill="#fff8e1"/>
      <rect x="304" y="24" width="12" height="82" fill="#394149" stroke="#626d78" stroke-width="1"/>
      <rect x="300" y="20" width="20" height="8" fill="#dfe6e9"/>
      <rect x="302" y="22" width="16" height="4" fill="#fff8e1"/>
      <!-- 3層メガスタンド＋大屋根 -->
      <polygon points="18,128 36,48 324,48 342,128" fill="#262c32" stroke="#505962" stroke-width="1.5"/>
      <polygon points="36,48 54,36 306,36 324,48" fill="#3e464f"/>
      <rect x="50" y="42" width="260" height="5" fill="${secondary}"/>
      <!-- 上中下3層スタンド帯 -->
      <rect x="46" y="56" width="268" height="15" fill="#171b1f"/>
      <rect x="50" y="60" width="260" height="6" fill="${primary}" opacity="0.9"/>
      <rect x="40" y="76" width="280" height="16" fill="#15191d"/>
      <rect x="44" y="80" width="272" height="7" fill="${primary}" opacity="0.8"/>
      <rect x="32" y="97" width="296" height="18" fill="#121619"/>
      <rect x="36" y="102" width="288" height="6" fill="${secondary}" opacity="0.75"/>
      <rect x="150" y="116" width="60" height="12" fill="#0d1013"/>
    `;
  } else {
    // heritage_ground (デフォルト：伝統レンガ建築＋4トラス照明)
    architecture = `
      <!-- 4基のクラシカル照明鉄塔 -->
      <line x1="42" y1="30" x2="48" y2="76" stroke="#8a949e" stroke-width="2"/>
      <rect x="34" y="24" width="16" height="8" fill="#d0d7de"/>
      <rect x="36" y="26" width="12" height="4" fill="#fff8e1"/>
      <line x1="318" y1="30" x2="312" y2="76" stroke="#8a949e" stroke-width="2"/>
      <rect x="310" y="24" width="16" height="8" fill="#d0d7de"/>
      <rect x="312" y="26" width="12" height="4" fill="#fff8e1"/>
      <!-- 切妻屋根＆レンガ外壁 -->
      <polygon points="48,74 180,50 312,74" fill="#373f47" stroke="#5a6570" stroke-width="1.5"/>
      <rect x="44" y="74" width="272" height="54" fill="#6b3a2e" stroke="#4a261d" stroke-width="1.5"/>
      <rect x="44" y="74" width="272" height="6" fill="${primary}"/>
      <rect x="56" y="84" width="248" height="20" fill="#181c20"/>
      <rect x="60" y="88" width="240" height="7" fill="${primary}" opacity="0.85"/>
      <rect x="60" y="97" width="240" height="3" fill="${secondary}" opacity="0.8"/>
      <!-- レンガアーチゲート -->
      <rect x="78" y="110" width="24" height="18" rx="10" fill="#121518"/>
      <rect x="168" y="108" width="24" height="20" rx="10" fill="#121518"/>
      <rect x="258" y="110" width="24" height="18" rx="10" fill="#121518"/>
    `;
  }

  // 改修Lvに応じた照明ドット数・上層グレード表記
  let levelDots = '';
  for (let i = 0; i < 5; i++) {
    levelDots += `<rect x="${296 + i * 10}" y="12" width="7" height="4" fill="${i < lv ? '#2ecc71' : '#2c3238'}"/>`;
  }

  return `
    <svg viewBox="0 0 360 184" class="commercial-stadium-svg ${compact ? 'is-compact' : ''}" role="img" aria-label="スタジアム外観グラフィック">
      <defs>
        <linearGradient id="${uid}_sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#131920"/>
          <stop offset="100%" stop-color="#1d242c"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="360" height="184" fill="url(#${uid}_sky)"/>
      <!-- 遠景ナイトグロウ -->
      <ellipse cx="180" cy="112" rx="145" ry="26" fill="${primary}" opacity="0.08"/>
      ${levelDots}
      ${architecture}
      <!-- 前景ピッチ＆タッチライン -->
      <polygon points="8,184 36,128 324,128 352,184" fill="#1e6b3a"/>
      <polygon points="62,184 80,128 122,128 112,184" fill="#237842"/>
      <polygon points="164,184 166,128 194,128 196,184" fill="#237842"/>
      <polygon points="248,184 238,128 280,128 298,184" fill="#237842"/>
      <line x1="36" y1="128" x2="324" y2="128" stroke="${primary}" stroke-width="3"/>
      <line x1="40" y1="133" x2="320" y2="133" stroke="rgba(255,255,255,0.5)" stroke-width="1.2"/>
      <ellipse cx="180" cy="158" rx="28" ry="11" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
      <line x1="180" y1="133" x2="180" y2="184" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>
      <!-- サイドLEDバナー -->
      <rect x="60" y="126" width="240" height="4" fill="${secondary}" opacity="0.8"/>
    </svg>
  `.trim();
}

/**
 * 席ランク別の俯瞰座席マップSVGを生成する（スタジアム固有の席配置・建築構造に準拠）
 */
function getStadiumSeatingMapSvg(stadiumId = 'heritage_ground', club = null, zoneResults = [], activeZoneId = null) {
  const safeHex = (val, fallback) => (/^#[0-9a-fA-F]{3,8}$/.test(String(val || '').trim()) ? String(val).trim() : fallback);
  const primary = safeHex(club && club.primaryColor, '#2ecc71');
  const results = Array.isArray(zoneResults) ? zoneResults : [];
  const hasZone = (id) => results.some(z => z && z.id === id && Number(z.capacity || 0) > 0);
  const resolvedActiveId = hasZone(activeZoneId)
    ? activeZoneId
    : ((results[0] && results[0].id) || 'main');

  const _curSym = typeof getCurrencySymbol === 'function' ? getCurrencySymbol() : '£';
  const getZoneInfo = (id, fallbackName) => {
    const found = results.find(z => z && z.id === id);
    if (!found) {
      return {
        id,
        name: fallbackName,
        priceText: `${_curSym}--`,
        capText: '--席',
        occText: '--%',
        ratingColor: '#e6edf3',
        exists: false
      };
    }
    const ratingColor = found.ratingClass === 'accent-red'
      ? '#f87171'
      : (found.ratingClass === 'accent-gold' ? '#fbbf24' : '#2ecc71');
    return {
      id,
      name: found.name || fallbackName,
      priceText: `${_curSym}${found.price}`,
      capText: `${Number(found.capacity || 0).toLocaleString()}席`,
      occText: `${found.occupancyPct}%`,
      ratingColor,
      exists: Number(found.capacity || 0) > 0
    };
  };

  const goalInfo = getZoneInfo('goal', 'ゴール裏');
  const backInfo = getZoneInfo('back', 'バックスタンド');
  const mainInfo = getZoneInfo('main', 'メインスタンド');
  const vipInfo = getZoneInfo('vip', 'VIPボックス');

  const isZoneActive = (id) => resolvedActiveId === id;
  const zoneFill = (id, baseColor) => (isZoneActive(id) ? primary : baseColor);
  const zoneStroke = (id, baseStroke = 'rgba(255,255,255,0.24)') => (isZoneActive(id) ? '#2ecc71' : baseStroke);
  const boxFill = (id) => (isZoneActive(id) ? '#232c26' : '#202429');
  const boxStroke = (id) => (isZoneActive(id) ? '#2ecc71' : 'rgba(255,255,255,0.18)');
  const boxStrokeWidth = (id) => (isZoneActive(id) ? '1.8' : '1');
  const lineStroke = (id) => (isZoneActive(id) ? '#2ecc71' : 'rgba(255,255,255,0.3)');
  const lineDash = (id) => (isZoneActive(id) ? '' : 'stroke-dasharray="2.5 2.5"');
  const titleColor = (id) => (isZoneActive(id) ? '#2ecc71' : '#cbd5e1');

  const renderCalloutBox = (info, x, y, w = 122, h = 48) => {
    if (!info || !info.exists) return '';
    const cx = x + w / 2;
    return `
      <g class="seat-map-zone ${isZoneActive(info.id) ? 'is-active' : ''}" data-seat-zone="${info.id}" style="cursor:pointer;">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${boxFill(info.id)}" stroke="${boxStroke(info.id)}" stroke-width="${boxStrokeWidth(info.id)}"/>
        <text x="${cx}" y="${y + 14}" text-anchor="middle" fill="${titleColor(info.id)}" font-size="10" font-weight="700">${info.name}</text>
        <text x="${cx}" y="${y + 30}" text-anchor="middle" fill="${info.ratingColor}" font-size="13.5" font-weight="800">${info.priceText}</text>
        <text x="${cx}" y="${y + 42}" text-anchor="middle" fill="#8b949e" font-size="9" font-weight="600">${info.capText}　${info.occText}</text>
      </g>
    `;
  };

  const renderLeader = (id, points, dotX, dotY) => {
    if (!hasZone(id)) return '';
    return `
      <g fill="none" stroke-width="${isZoneActive(id) ? '1.6' : '1.1'}">
        <polyline points="${points}" stroke="${lineStroke(id)}" ${lineDash(id)}/>
        <circle cx="${dotX}" cy="${dotY}" r="3.2" fill="${isZoneActive(id) ? '#2ecc71' : '#8b949e'}" stroke="#161a1e" stroke-width="1"/>
      </g>
    `;
  };

  const isBowl = ['modern_bowl', 'sky_arch_dome', 'grand_cathedral'].includes(stadiumId);
  const isSingleStand = stadiumId === 'community_park';
  const isFortress = stadiumId === 'compact_fortress';
  const isHeritage = stadiumId === 'heritage_ground';
  const isCounty = stadiumId === 'county_arena';
  const isArchDome = stadiumId === 'sky_arch_dome';
  const isCathedral = stadiumId === 'grand_cathedral';

  let standsSvg = '';
  let archDecorSvg = '';
  let leaderSvg = '';

  if (isSingleStand) {
    // 1. コミュニティ・パーク：メインスタンド1面＋右隣クラブハウス特別席（他3面は芝生・低フェンス＋4隅照明ポール）
    standsSvg = `
      <rect x="76" y="74" width="188" height="86" rx="4" fill="rgba(30, 88, 46, 0.22)" stroke="rgba(255,255,255,0.14)" stroke-dasharray="3 3" stroke-width="1"/>
      <g fill="#f39c12" opacity="0.85">
        <circle cx="82" cy="80" r="2.2"/><circle cx="258" cy="80" r="2.2"/>
        <circle cx="82" cy="156" r="2.2"/><circle cx="258" cy="156" r="2.2"/>
      </g>
      <g class="seat-map-zone ${isZoneActive('main') ? 'is-active' : ''}" data-seat-zone="main" style="cursor:pointer;">
        <rect x="94" y="160" width="142" height="24" rx="3" fill="${zoneFill('main', '#293744')}" stroke="${zoneStroke('main')}" stroke-width="${isZoneActive('main') ? '1.8' : '1.1'}"/>
        <line x1="98" y1="168" x2="232" y2="168" stroke="rgba(255,255,255,0.14)" stroke-width="0.9"/>
        <line x1="98" y1="176" x2="232" y2="176" stroke="rgba(255,255,255,0.14)" stroke-width="0.9"/>
      </g>
      <g class="seat-map-zone ${isZoneActive('vip') ? 'is-active' : ''}" data-seat-zone="vip" style="cursor:pointer;">
        <rect x="240" y="160" width="24" height="22" rx="2.5" fill="${zoneFill('vip', '#5c4119')}" stroke="${zoneStroke('vip', '#d4ac0d')}" stroke-width="${isZoneActive('vip') ? '1.8' : '1.1'}"/>
      </g>
    `;
    leaderSvg = `
      ${renderLeader('main', '128,216 146,216 146,174', 146, 174)}
      ${renderLeader('vip', '252,192 252,172', 252, 172)}
    `;
  } else if (isBowl) {
    // 6. モダン・ボウル / 7. スカイアーチ / 8. グランド・カテドラル：連続オーバルボウル＋ピッチ沿い四角内周
    const vipW = isArchDome ? 84 : (isCathedral ? 78 : 70);
    const vipX = Math.round(170 - vipW / 2);
    const outerRx = isCathedral ? 120 : 114;
    const outerRy = isCathedral ? 65 : 61;

    archDecorSvg = `
      <ellipse cx="170" cy="123" rx="${outerRx + 5}" ry="${outerRy + 4}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
      ${isCathedral ? `
        <ellipse cx="170" cy="123" rx="${outerRx - 11}" ry="${outerRy - 8}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="0.9" pointer-events="none"/>
        <g stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round">
          <line x1="76" y1="74" x2="88" y2="84"/><line x1="84" y1="68" x2="94" y2="79"/>
          <line x1="264" y1="74" x2="252" y2="84"/><line x1="256" y1="68" x2="246" y2="79"/>
          <line x1="76" y1="172" x2="88" y2="162"/><line x1="84" y1="178" x2="94" y2="167"/>
          <line x1="264" y1="172" x2="252" y2="162"/><line x1="256" y1="178" x2="246" y2="167"/>
        </g>
        <g fill="#fbbf24">
          <circle cx="91" cy="81" r="2.6"/><circle cx="249" cy="81" r="2.6"/>
          <circle cx="91" cy="165" r="2.6"/><circle cx="249" cy="165" r="2.6"/>
        </g>
      ` : ''}
      ${isArchDome ? `
        <path d="M 68 72 Q 36 123 68 174" fill="none" stroke="#cbd5e1" stroke-width="2.8" stroke-linecap="round" opacity="0.85"/>
        <path d="M 68 72 Q 41 123 68 174" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1" stroke-dasharray="3 2"/>
      ` : ''}
    `;

    standsSvg = `
      <g class="seat-map-zone ${isZoneActive('back') ? 'is-active' : ''}" data-seat-zone="back" style="cursor:pointer;">
        <path d="M 88 86 L 78 72 C 118 55 222 55 262 72 L 252 86 Z" fill="${zoneFill('back', '#2a394a')}" stroke="${zoneStroke('back')}" stroke-width="${isZoneActive('back') ? '1.8' : '1.1'}"/>
      </g>
      <g class="seat-map-zone ${isZoneActive('goal') ? 'is-active' : ''}" data-seat-zone="goal" style="cursor:pointer;">
        <path d="M 88 88 L 76 74 C 52 98 52 148 76 172 L 88 158 Z" fill="${zoneFill('goal', '#2f3d4c')}" stroke="${zoneStroke('goal')}" stroke-width="${isZoneActive('goal') ? '1.8' : '1.1'}"/>
        <path d="M 252 88 L 264 74 C 288 98 288 148 264 172 L 252 158 Z" fill="${zoneFill('goal', '#2f3d4c')}" stroke="${zoneStroke('goal')}" stroke-width="${isZoneActive('goal') ? '1.8' : '1.1'}"/>
      </g>
      <g class="seat-map-zone ${isZoneActive('main') ? 'is-active' : ''}" data-seat-zone="main" style="cursor:pointer;">
        <path d="M 88 160 L 78 174 C 118 191 222 191 262 174 L 252 160 Z" fill="${zoneFill('main', '#293744')}" stroke="${zoneStroke('main')}" stroke-width="${isZoneActive('main') ? '1.8' : '1.1'}"/>
      </g>
      <g class="seat-map-zone ${isZoneActive('vip') ? 'is-active' : ''}" data-seat-zone="vip" style="cursor:pointer;">
        <rect x="${vipX}" y="177" width="${vipW}" height="7.5" rx="2" fill="${zoneFill('vip', '#544018')}" stroke="${zoneStroke('vip', '#d4ac0d')}" stroke-width="${isZoneActive('vip') ? '1.8' : '1.1'}"/>
      </g>
    `;
    leaderSvg = `
      ${renderLeader('goal', '70,54 70,104', 70, 104)}
      ${renderLeader('back', '212,30 186,30 186,72', 186, 72)}
      ${renderLeader('main', '128,216 140,216 140,170', 140, 170)}
      ${renderLeader('vip', '212,216 196,216 196,181', 196, 181)}
    `;
  } else {
    // 2. バロウ / 3. カウンティ / 4. ヘリテージ / 5. コンパクト・フォートレス：4面独立四角スタンド＋4隅照明塔
    const thick = isFortress ? 26 : (isHeritage || isCounty ? 23 : 19);
    const gap = isFortress ? 2 : 4;
    const topY = 90 - gap - thick;
    const botY = 156 + gap;
    const leftX = 94 - gap - (thick + 4);
    const rightX = 246 + gap;
    const sideW = thick + 4;
    const hasTwoTiers = isCounty || isHeritage || isFortress;

    archDecorSvg = `
      <g fill="#f39c12" opacity="0.9">
        <circle cx="${leftX + 5}" cy="${topY + 5}" r="2.8"/>
        <circle cx="${rightX + sideW - 5}" cy="${topY + 5}" r="2.8"/>
        <circle cx="${leftX + 5}" cy="${botY + thick - 5}" r="2.8"/>
        <circle cx="${rightX + sideW - 5}" cy="${botY + thick - 5}" r="2.8"/>
      </g>
      ${isHeritage ? `
        <rect x="94" y="${topY}" width="152" height="2.4" fill="#9c4a38" opacity="0.85"/>
        <rect x="148" y="${botY + thick - 1}" width="44" height="5" rx="1" fill="#9c4a38" stroke="rgba(255,255,255,0.2)" stroke-width="0.8"/>
      ` : ''}
      ${isFortress ? `
        <rect x="92" y="${topY - 2}" width="156" height="2" fill="${primary}" opacity="0.7"/>
        <rect x="92" y="${botY + thick}" width="156" height="2" fill="${primary}" opacity="0.7"/>
      ` : ''}
    `;

    standsSvg = `
      <g class="seat-map-zone ${isZoneActive('back') ? 'is-active' : ''}" data-seat-zone="back" style="cursor:pointer;">
        <rect x="94" y="${topY}" width="152" height="${thick}" rx="3" fill="${zoneFill('back', '#2a394a')}" stroke="${zoneStroke('back')}" stroke-width="${isZoneActive('back') ? '1.8' : '1.1'}"/>
        ${hasTwoTiers ? `<line x1="98" y1="${topY + thick / 2}" x2="242" y2="${topY + thick / 2}" stroke="rgba(255,255,255,0.16)" stroke-width="0.9"/>` : ''}
      </g>
      <g class="seat-map-zone ${isZoneActive('goal') ? 'is-active' : ''}" data-seat-zone="goal" style="cursor:pointer;">
        <rect x="${leftX}" y="84" width="${sideW}" height="78" rx="3" fill="${zoneFill('goal', '#2f3d4c')}" stroke="${zoneStroke('goal')}" stroke-width="${isZoneActive('goal') ? '1.8' : '1.1'}"/>
        <rect x="${rightX}" y="84" width="${sideW}" height="78" rx="3" fill="${zoneFill('goal', '#2f3d4c')}" stroke="${zoneStroke('goal')}" stroke-width="${isZoneActive('goal') ? '1.8' : '1.1'}"/>
        ${hasTwoTiers ? `
          <line x1="${leftX + sideW / 2}" y1="88" x2="${leftX + sideW / 2}" y2="158" stroke="rgba(255,255,255,0.16)" stroke-width="0.9"/>
          <line x1="${rightX + sideW / 2}" y1="88" x2="${rightX + sideW / 2}" y2="158" stroke="rgba(255,255,255,0.16)" stroke-width="0.9"/>
        ` : ''}
      </g>
      <g class="seat-map-zone ${isZoneActive('main') ? 'is-active' : ''}" data-seat-zone="main" style="cursor:pointer;">
        <rect x="94" y="${botY}" width="152" height="${thick}" rx="3" fill="${zoneFill('main', '#293744')}" stroke="${zoneStroke('main')}" stroke-width="${isZoneActive('main') ? '1.8' : '1.1'}"/>
      </g>
      <g class="seat-map-zone ${isZoneActive('vip') ? 'is-active' : ''}" data-seat-zone="vip" style="cursor:pointer;">
        <rect x="136" y="${botY + thick - 7.5}" width="68" height="7" rx="1.8" fill="${zoneFill('vip', '#544018')}" stroke="${zoneStroke('vip', '#d4ac0d')}" stroke-width="${isZoneActive('vip') ? '1.8' : '1.1'}"/>
      </g>
    `;
    leaderSvg = `
      ${renderLeader('goal', `${leftX + sideW / 2},54 ${leftX + sideW / 2},94`, leftX + sideW / 2, 94)}
      ${renderLeader('back', `212,30 186,30 186,${topY + thick / 2}`, 186, topY + thick / 2)}
      ${renderLeader('main', `128,216 140,216 140,${botY + 7}`, 140, botY + 7)}
      ${renderLeader('vip', `212,216 196,216 196,${botY + thick - 4}`, 196, botY + thick - 4)}
    `;
  }

  return `
    <svg viewBox="0 0 340 246" class="commercial-seatmap-svg" data-seatmap-stadium="${stadiumId}" role="img" aria-label="スタジアム座席配置マップ">
      <rect x="0" y="0" width="340" height="246" rx="6" fill="#161a1e"/>

      <!-- 薄いグリッド線 -->
      <g stroke="rgba(255,255,255,0.035)" stroke-width="1">
        <line x1="68" y1="0" x2="68" y2="246"/>
        <line x1="136" y1="0" x2="136" y2="246"/>
        <line x1="204" y1="0" x2="204" y2="246"/>
        <line x1="272" y1="0" x2="272" y2="246"/>
        <line x1="0" y1="62" x2="340" y2="62"/>
        <line x1="0" y1="123" x2="340" y2="123"/>
        <line x1="0" y1="184" x2="340" y2="184"/>
      </g>

      ${standsSvg}

      <!-- 中央ピッチ -->
      <rect x="94" y="90" width="152" height="66" rx="2" fill="#1e6b3a" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
      <rect x="119" y="90" width="25" height="66" fill="#237842"/>
      <rect x="170" y="90" width="25" height="66" fill="#237842"/>
      <rect x="220" y="90" width="26" height="66" fill="#237842"/>
      <line x1="170" y1="90" x2="170" y2="156" stroke="rgba(255,255,255,0.5)" stroke-width="1"/>
      <circle cx="170" cy="123" r="12" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1"/>
      <rect x="94" y="108" width="14" height="30" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
      <rect x="232" y="108" width="14" height="30" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>

      ${archDecorSvg}
      ${leaderSvg}

      <!-- 実在する席種のラベルボックス -->
      ${renderCalloutBox(goalInfo, 6, 6)}
      ${renderCalloutBox(backInfo, 212, 6)}
      ${renderCalloutBox(mainInfo, 6, 192)}
      ${renderCalloutBox(vipInfo, 212, 192)}
    </svg>
  `.trim();
}

/**
 * グッズ画像URLを返す
 */
function getMerchItemImageUrl(merchId = 'scarf') {
  const safeId = String(merchId || 'scarf').replace(/[^a-z0-9_-]/gi, '');
  return `assets/images/merch/${safeId}.webp?v=20261213_stylized`;
}

/**
 * 全28社スポンサーの透過ベクターロゴSVGを生成する（業種・企業ごとに異なる8種以上のブランドフォーマット）
 */
function getSponsorLogoSvg(sponsorOrId = '', sectorHint = '') {
  const rawId = typeof sponsorOrId === 'object' && sponsorOrId !== null
    ? (sponsorOrId.id || sponsorOrId.name || '')
    : String(sponsorOrId || '');
  const rawName = typeof sponsorOrId === 'object' && sponsorOrId !== null
    ? (sponsorOrId.name || sponsorOrId.id || '')
    : String(sponsorOrId || '');

  const NAME_TO_ID = {
    'Apex Global Bank': 'sp_global_fin',
    'Britannia Airways': 'sp_airways',
    'Nexa Cloud Systems': 'sp_tech_core',
    'Veloce Motors UK': 'sp_motors',
    'NorthSea Energy': 'sp_energy',
    'Albion Heritage Co.': 'sp_local_bet',
    'Nova Telecom': 'slv_nova_tel',
    'Metro Pay': 'slv_metro_pay',
    'Vanguard Sport': 'slv_vanguard',
    'Sterling Logistics': 'slv_sterling_log',
    'Harbor Brew Co.': 'slv_harbor_brew',
    'Crown Wear': 'slv_crown_wear',
    'Apex BioLab': 'trn_apex_bio',
    'Kinetix Tech': 'trn_kinetix',
    'Titan Nutrition': 'trn_titan_nut',
    'Aegis Insurance': 'trn_aegis_ins',
    'Pulse Hydration': 'trn_pulse_hyd',
    'Midland Print': 'trn_midland',
    'Crown Arena Group': 'std_arena_grp',
    'Skyline Construction': 'std_skyline',
    'Albion Rail & Transit': 'std_transit',
    'Royal Guard Security': 'std_royal_sec',
    'Thames Estates': 'std_thames_est',
    'Zenith Capital': 'prt_zenith_cap',
    'Velox Energy Drink': 'prt_velox_bev',
    'Aurora Analytics': 'prt_aurora_tech',
    'Harbor Trust Bank': 'prt_harbor_bank',
    'Meridian Mobility': 'prt_meridian_air'
  };

  const id = NAME_TO_ID[rawId] || NAME_TO_ID[rawName] || rawId;

  const SANS = 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  const SERIF = 'Georgia, "Times New Roman", serif';
  const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

  // 各企業ごとにレイアウト・書体・シンボル構造・配色を完全差別化（全28社）
  const CUSTOM_SVG = {
    // ===== 胸スポンサー (6社) =====
    // 1. 重厚なセリフ体ワードマーク＋中央クレスト（国際金融）
    sp_global_fin: `
      <rect x="1" y="2" width="114" height="32" rx="3" fill="rgba(251,191,36,0.06)" stroke="#fbbf24" stroke-width="0.9" stroke-opacity="0.45"/>
      <polygon points="15,9 23,25 7,25" fill="none" stroke="#fbbf24" stroke-width="1.8"/>
      <polygon points="15,15 19,23 11,23" fill="#fbbf24"/>
      <text x="68" y="17.5" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700" letter-spacing="2.4" font-family='${SERIF}'>APEX</text>
      <line x1="34" y1="20.5" x2="102" y2="20.5" stroke="#fbbf24" stroke-width="0.8" opacity="0.7"/>
      <text x="68" y="29" text-anchor="middle" fill="#fbbf24" font-size="6.4" font-weight="700" letter-spacing="2.0" font-family="${SANS}">GLOBAL BANK</text>
    `,
    // 2. 航空リボン＋斜体ウィング・ワードマーク（航空）
    sp_airways: `
      <path d="M5,27 C24,25 46,16 111,8" fill="none" stroke="#38bdf8" stroke-width="1.5" opacity="0.5"/>
      <path d="M7,22 C16,20 22,14 29,7 C25,16 20,21 12,25 Z" fill="#60a5fa"/>
      <path d="M12,16 L24,13 L17,19 Z" fill="#f8fafc"/>
      <text x="33" y="19" fill="#f8fafc" font-size="10.5" font-weight="800" font-style="italic" letter-spacing="0.9" font-family="${SANS}">BRITANNIA</text>
      <text x="34" y="28.5" fill="#93c5fd" font-size="6.8" font-weight="700" letter-spacing="2.8" font-family="${SANS}">AIRWAYS</text>
    `,
    // 3. ミニマル・テック系ドット＆ワードマーク（クラウドIT）
    sp_tech_core: `
      <rect x="6" y="8" width="19" height="19" rx="5" fill="rgba(34,211,238,0.14)" stroke="#22d3ee" stroke-width="1.4"/>
      <circle cx="12" cy="14" r="2" fill="#22d3ee"/>
      <circle cx="19" cy="21" r="2" fill="#818cf8"/>
      <line x1="12" y1="14" x2="19" y2="21" stroke="#e2e8f0" stroke-width="1.4"/>
      <text x="31" y="21.5" fill="#f8fafc" font-size="13.5" font-weight="900" letter-spacing="0.8" font-family="${SANS}">nexa<tspan fill="#22d3ee">.</tspan></text>
      <text x="77" y="21" fill="#94a3b8" font-size="7.2" font-weight="700" letter-spacing="0.8" font-family="${MONO}">CLOUD</text>
    `,
    // 4. スポーツカー風エンブレム盾＋斜体スピードロゴ（自動車）
    sp_motors: `
      <path d="M6,10 L110,10 L105,27 L11,27 Z" fill="rgba(248,113,113,0.10)" stroke="rgba(248,113,113,0.45)" stroke-width="1"/>
      <polygon points="15,13 21,13 24,22 28,13 33,13 25,25 22,25" fill="#f87171"/>
      <text x="38" y="22.5" fill="#f8fafc" font-size="11.8" font-weight="900" font-style="italic" letter-spacing="1.4" font-family="${SANS}">VELOCE</text>
      <line x1="94" y1="14" x2="103" y2="14" stroke="#f87171" stroke-width="2"/>
      <line x1="92" y1="19" x2="101" y2="19" stroke="#cbd5e1" stroke-width="1.5"/>
    `,
    // 5. ツートンピル型クリーンエネルギーロゴ（エネルギー）
    sp_energy: `
      <rect x="4" y="6" width="108" height="24" rx="12" fill="rgba(46,204,113,0.10)" stroke="#2ecc71" stroke-width="1.2"/>
      <circle cx="17" cy="18" r="7" fill="#2ecc71"/>
      <path d="M17,12 L14,19 L18,19 L16.5,24 L21,17 L17.5,17 Z" fill="#13181d"/>
      <text x="30" y="17.5" fill="#f8fafc" font-size="9.6" font-weight="800" letter-spacing="0.7" font-family="${SANS}">NORTHSEA</text>
      <text x="30" y="25.5" fill="#4ade80" font-size="6.4" font-weight="700" letter-spacing="2.2" font-family="${SANS}">ENERGY</text>
    `,
    // 6. 英国老舗ダブルフレーム・スタンプ風（地域産業）
    sp_local_bet: `
      <rect x="4" y="3" width="108" height="30" rx="2" fill="none" stroke="#d97706" stroke-width="1.3"/>
      <rect x="7" y="6" width="102" height="24" rx="1" fill="none" stroke="#fde68a" stroke-width="0.6" stroke-dasharray="2 2"/>
      <text x="58" y="18.5" text-anchor="middle" fill="#fde68a" font-size="10.8" font-weight="700" letter-spacing="2.2" font-family='${SERIF}'>ALBION</text>
      <text x="58" y="27" text-anchor="middle" fill="#d97706" font-size="6.2" font-weight="700" letter-spacing="1.8" font-family="${SANS}">HERITAGE CO. · EST. 1894</text>
    `,

    // ===== 袖スポンサー (6社) =====
    // 7. 電波リング＋モダン小文字ブランド（通信）
    slv_nova_tel: `
      <circle cx="18" cy="18" r="3" fill="#38bdf8"/>
      <circle cx="18" cy="18" r="7.5" fill="none" stroke="#a78bfa" stroke-width="1.6" stroke-dasharray="14 6"/>
      <circle cx="18" cy="18" r="12" fill="none" stroke="#38bdf8" stroke-width="1.1" stroke-dasharray="18 10" opacity="0.75"/>
      <text x="36" y="22.5" fill="#f8fafc" font-size="14" font-weight="800" letter-spacing="1.2" font-family="${SANS}">nova</text>
      <rect x="79" y="12" width="29" height="12" rx="6" fill="#a78bfa"/>
      <text x="93.5" y="20.5" text-anchor="middle" fill="#0f172a" font-size="6.6" font-weight="900" font-family="${SANS}">5G</text>
    `,
    // 8. フィンテック・分割タグ型（フィンテック）
    slv_metro_pay: `
      <rect x="5" y="7" width="60" height="22" rx="4" fill="#1e293b" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
      <rect x="65" y="7" width="44" height="22" rx="4" fill="#10b981"/>
      <text x="35" y="21.5" text-anchor="middle" fill="#f8fafc" font-size="10.2" font-weight="800" letter-spacing="0.8" font-family="${SANS}">METRO</text>
      <text x="87" y="21.5" text-anchor="middle" fill="#062016" font-size="10.6" font-weight="900" letter-spacing="0.6" font-family="${SANS}">PAY</text>
    `,
    // 9. アスレチック・太斜体ロゴ（スポーツ用品）
    slv_vanguard: `
      <polygon points="8,8 17,8 22,22 27,8 35,8 23,29 20,29" fill="#f43f5e"/>
      <polygon points="17,8 27,8 22,18" fill="#f8fafc"/>
      <text x="39" y="19" fill="#f8fafc" font-size="10.4" font-weight="900" font-style="italic" letter-spacing="0.4" font-family="${SANS}">VANGUARD</text>
      <line x1="39" y1="22.5" x2="108" y2="22.5" stroke="#f43f5e" stroke-width="2"/>
      <text x="108" y="30" text-anchor="end" fill="#cbd5e1" font-size="6.2" font-weight="700" letter-spacing="2.2" font-family="${SANS}">SPORT</text>
    `,
    // 10. インダストリアル矢印コンテナ型（物流）
    slv_sterling_log: `
      <rect x="5" y="6" width="106" height="24" rx="2" fill="rgba(56,189,248,0.08)" stroke="rgba(56,189,248,0.35)" stroke-width="1"/>
      <polygon points="5,6 28,6 22,30 5,30" fill="#fb923c"/>
      <polyline points="11,18 19,18 16,14" fill="none" stroke="#13181d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="33" y="17.5" fill="#f8fafc" font-size="9.8" font-weight="800" letter-spacing="1.0" font-family="${SANS}">STERLING</text>
      <text x="33" y="25.5" fill="#38bdf8" font-size="6.4" font-weight="700" letter-spacing="1.6" font-family="${MONO}">LOGISTICS</text>
    `,
    // 11. クラフト飲料エンブレムバッジ型（飲料）
    slv_harbor_brew: `
      <circle cx="20" cy="18" r="13" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" stroke-width="1.6"/>
      <path d="M20,10 L20,24 M15,15 L25,15 M13,21 C13,26 27,26 27,21" fill="none" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
      <text x="40" y="17" fill="#fde68a" font-size="11.2" font-weight="700" letter-spacing="1.1" font-family='${SERIF}'>HARBOR</text>
      <text x="40" y="27" fill="#f59e0b" font-size="7.0" font-weight="700" letter-spacing="2.2" font-family="${SANS}">BREW CO.</text>
    `,
    // 12. ミニマル・ファッションワードマーク（アパレル）
    slv_crown_wear: `
      <polygon points="48,9 51,4 55,8 58,3 61,8 65,4 68,9" fill="#eab308"/>
      <text x="58" y="22" text-anchor="middle" fill="#f8fafc" font-size="11.2" font-weight="300" letter-spacing="4.2" font-family="${SANS}">CROWN</text>
      <line x1="26" y1="26" x2="90" y2="26" stroke="rgba(234,179,8,0.55)" stroke-width="0.9"/>
      <text x="58" y="33" text-anchor="middle" fill="#94a3b8" font-size="5.8" font-weight="700" letter-spacing="3.0" font-family="${SANS}">LONDON WEAR</text>
    `,

    // ===== 練習場スポンサー (6社) =====
    // 13. バイオサイエンス・DNAモノグラム（スポーツ科学）
    trn_apex_bio: `
      <circle cx="18" cy="18" r="12" fill="rgba(74,222,128,0.12)" stroke="#4ade80" stroke-width="1.3"/>
      <path d="M13,10 C23,14 13,22 23,26" fill="none" stroke="#4ade80" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M23,10 C13,14 23,22 13,26" fill="none" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round"/>
      <text x="36" y="17.5" fill="#f8fafc" font-size="10.4" font-weight="800" letter-spacing="1.4" font-family="${SANS}">APEX</text>
      <text x="36" y="27.5" fill="#4ade80" font-size="7.6" font-weight="700" letter-spacing="1.4" font-family="${MONO}">BIO·LAB</text>
    `,
    // 14. テレメトリー波形＋モノスペース（データ解析）
    trn_kinetix: `
      <rect x="4" y="5" width="108" height="26" rx="4" fill="rgba(15,23,42,0.75)" stroke="rgba(96,165,250,0.4)" stroke-width="1"/>
      <polyline points="9,23 15,16 20,21 26,11 32,18" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="38" y="21.5" fill="#f8fafc" font-size="10.6" font-weight="800" letter-spacing="1.2" font-family="${MONO}">KINETIX</text>
      <circle cx="102" cy="11" r="2.2" fill="#60a5fa"/>
    `,
    // 15. ヘビーウェイト盾ロゴ（栄養補助）
    trn_titan_nut: `
      <polygon points="8,7 28,7 26,22 18,29 10,22" fill="#fb923c"/>
      <text x="18" y="21" text-anchor="middle" fill="#13181d" font-size="13" font-weight="900" font-family="${SANS}">T</text>
      <text x="35" y="18" fill="#f8fafc" font-size="12.5" font-weight="900" letter-spacing="1.5" font-family="${SANS}">TITAN</text>
      <text x="35" y="27.5" fill="#fb923c" font-size="6.4" font-weight="800" letter-spacing="1.9" font-family="${SANS}">NUTRITION</text>
    `,
    // 16. クレスト盾＋トラスト体（保険）
    trn_aegis_ins: `
      <path d="M18,5 L29,9 L27.5,21 C26.5,26.5 18,30.5 18,30.5 C18,30.5 9.5,26.5 8.5,21 L7,9 Z" fill="rgba(147,197,253,0.14)" stroke="#93c5fd" stroke-width="1.6"/>
      <path d="M13.5,18 L17,21.5 L23,14" fill="none" stroke="#f8fafc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="36" y="17.5" fill="#f8fafc" font-size="11.2" font-weight="700" letter-spacing="1.8" font-family='${SERIF}'>AEGIS</text>
      <text x="36" y="27" fill="#93c5fd" font-size="6.4" font-weight="700" letter-spacing="1.6" font-family="${SANS}">INSURANCE</text>
    `,
    // 17. スポーティな水滴＋斜体パルス（飲料）
    trn_pulse_hyd: `
      <path d="M17,5 C17,5 26,15 26,21 A9,9 0 0,1 8,21 C8,15 17,5 17,5 Z" fill="#38bdf8"/>
      <polyline points="11,21 15,21 16.5,17 18.5,24 20,21 23,21" fill="none" stroke="#0c1118" stroke-width="1.8" stroke-linecap="round"/>
      <text x="32" y="19" fill="#38bdf8" font-size="12.5" font-weight="900" font-style="italic" letter-spacing="0.8" font-family="${SANS}">PULSE</text>
      <text x="33" y="27.5" fill="#e2e8f0" font-size="6.2" font-weight="700" letter-spacing="2.0" font-family="${SANS}">HYDRATION</text>
    `,
    // 18. 英国地方紙・エディトリアル枠（地域メディア）
    trn_midland: `
      <line x1="6" y1="6" x2="110" y2="6" stroke="#cbd5e1" stroke-width="1.6"/>
      <line x1="6" y1="30" x2="110" y2="30" stroke="#cbd5e1" stroke-width="1.6"/>
      <text x="58" y="19" text-anchor="middle" fill="#f8fafc" font-size="10.8" font-weight="700" letter-spacing="1.4" font-family='${SERIF}'>MIDLAND</text>
      <text x="58" y="27.5" text-anchor="middle" fill="#60a5fa" font-size="6.3" font-weight="700" letter-spacing="2.4" font-family="${SANS}">PRESS &amp; PRINT</text>
    `,

    // ===== スタジアムスポンサー (5社) =====
    // 19. 建築アーチ＋ゴールド王冠（不動産）
    std_arena_grp: `
      <path d="M10,27 A13,13 0 0,1 36,27" fill="none" stroke="#fbbf24" stroke-width="2.2"/>
      <polygon points="19,11 23,6 27,11" fill="#fbbf24"/>
      <text x="42" y="18" fill="#f8fafc" font-size="10.2" font-weight="800" letter-spacing="1.2" font-family="${SANS}">CROWN</text>
      <text x="42" y="27.5" fill="#fbbf24" font-size="6.8" font-weight="700" letter-spacing="1.5" font-family="${SANS}">ARENA GRP</text>
    `,
    // 20. ハザードバー建設ブロック型（建設）
    std_skyline: `
      <rect x="4" y="6" width="108" height="24" rx="2" fill="rgba(250,204,21,0.08)" stroke="#facc15" stroke-width="1.2"/>
      <rect x="10" y="15" width="4" height="11" fill="#94a3b8"/>
      <rect x="16" y="10" width="5" height="16" fill="#facc15"/>
      <rect x="23" y="13" width="4" height="13" fill="#cbd5e1"/>
      <text x="33" y="18" fill="#f8fafc" font-size="10.5" font-weight="900" letter-spacing="1.2" font-family="${SANS}">SKYLINE</text>
      <text x="33" y="26" fill="#facc15" font-size="6.0" font-weight="700" letter-spacing="1.6" font-family="${MONO}">CONSTRUCTION</text>
    `,
    // 21. 英国鉄道ラウンデル風（交通）
    std_transit: `
      <circle cx="20" cy="18" r="10.5" fill="none" stroke="#ef4444" stroke-width="3.2"/>
      <rect x="6" y="15.2" width="28" height="5.6" rx="1" fill="#38bdf8"/>
      <text x="38" y="17.5" fill="#f8fafc" font-size="10.4" font-weight="800" letter-spacing="0.9" font-family="${SANS}">ALBION</text>
      <text x="38" y="27" fill="#f87171" font-size="6.8" font-weight="800" letter-spacing="1.5" font-family="${SANS}">RAIL &amp; TRANSIT</text>
    `,
    // 22. エンブレム盾＋太枠バッジ（警備）
    std_royal_sec: `
      <rect x="4" y="5" width="108" height="26" rx="4" fill="rgba(30,58,138,0.28)" stroke="#fbbf24" stroke-width="1.1"/>
      <polygon points="18,9 26,12 24.5,22 18,27 11.5,22 10,12" fill="#fbbf24"/>
      <circle cx="18" cy="17.5" r="2.6" fill="#1e3a8a"/>
      <text x="32" y="17.5" fill="#f8fafc" font-size="9.6" font-weight="800" letter-spacing="1.0" font-family="${SANS}">ROYAL GUARD</text>
      <text x="32" y="26" fill="#fbbf24" font-size="6.4" font-weight="700" letter-spacing="1.9" font-family="${SANS}">SECURITY</text>
    `,
    // 23. リバーウェーブ＋エレガントセリフ（商業開発）
    std_thames_est: `
      <text x="58" y="16.5" text-anchor="middle" fill="#f8fafc" font-size="11.0" font-weight="700" letter-spacing="2.4" font-family='${SERIF}'>THAMES</text>
      <path d="M16,21.5 C32,18 46,25 58,21.5 C70,18 84,25 100,21.5" fill="none" stroke="#2ecc71" stroke-width="1.8" stroke-linecap="round"/>
      <text x="58" y="31" text-anchor="middle" fill="#fbbf24" font-size="6.4" font-weight="700" letter-spacing="2.8" font-family="${SANS}">ESTATES</text>
    `,

    // ===== 公式パートナー (5社) =====
    // 24. ミニマル幾何学ピラミッド＋ハイコントラスト（投資）
    prt_zenith_cap: `
      <polygon points="18,7 28,27 8,27" fill="none" stroke="#f8fafc" stroke-width="1.8"/>
      <polygon points="18,14 23,24 13,24" fill="#38bdf8"/>
      <text x="35" y="18" fill="#f8fafc" font-size="11.0" font-weight="700" letter-spacing="2.2" font-family="${SANS}">ZENITH</text>
      <text x="35" y="27" fill="#94a3b8" font-size="6.4" font-weight="700" letter-spacing="2.4" font-family="${SANS}">CAPITAL</text>
    `,
    // 25. ネオン稲妻エナジードリンク系（飲料）
    prt_velox_bev: `
      <rect x="4" y="6" width="108" height="24" rx="3" fill="#0d1512" stroke="#4ade80" stroke-width="1.3"/>
      <polygon points="21,8 12,19 18,19 16,28 26,16 20,16" fill="#4ade80"/>
      <text x="32" y="22.5" fill="#f8fafc" font-size="13.5" font-weight="900" font-style="italic" letter-spacing="1.2" font-family="${SANS}">VELOX</text>
      <text x="86" y="22" fill="#facc15" font-size="6.8" font-weight="900" font-style="italic" font-family="${SANS}">PWR</text>
    `,
    // 26. プリズム＆オーロラAIラボ（AI解析）
    prt_aurora_tech: `
      <polygon points="18,6 29,26 7,26" fill="none" stroke="#22d3ee" stroke-width="1.6"/>
      <polygon points="18,12 24,23 12,23" fill="none" stroke="#c084fc" stroke-width="1.4"/>
      <circle cx="18" cy="19.5" r="2.2" fill="#f8fafc"/>
      <text x="35" y="18" fill="#f8fafc" font-size="10.8" font-weight="800" letter-spacing="1.6" font-family="${SANS}">AURORA</text>
      <text x="35" y="27" fill="#c084fc" font-size="6.5" font-weight="700" letter-spacing="1.8" font-family="${MONO}">AI ANALYTICS</text>
    `,
    // 27. クラシック柱エンブレム銀行（銀行）
    prt_harbor_bank: `
      <polygon points="8,12 18,6 28,12" fill="#fbbf24"/>
      <line x1="12" y1="14" x2="12" y2="25" stroke="#38bdf8" stroke-width="2"/>
      <line x1="18" y1="14" x2="18" y2="25" stroke="#38bdf8" stroke-width="2"/>
      <line x1="24" y1="14" x2="24" y2="25" stroke="#38bdf8" stroke-width="2"/>
      <line x1="8" y1="27" x2="28" y2="27" stroke="#fbbf24" stroke-width="1.8"/>
      <text x="35" y="17.5" fill="#f8fafc" font-size="10.4" font-weight="700" letter-spacing="1.2" font-family='${SERIF}'>HARBOR</text>
      <text x="35" y="27" fill="#fbbf24" font-size="6.5" font-weight="700" letter-spacing="1.7" font-family="${SANS}">TRUST BANK</text>
    `,
    // 28. グローブ経線モビリティ（モビリティ）
    prt_meridian_air: `
      <circle cx="18" cy="18" r="10.5" fill="none" stroke="#60a5fa" stroke-width="1.6"/>
      <ellipse cx="18" cy="18" rx="4.5" ry="10.5" fill="none" stroke="#f8fafc" stroke-width="1.2"/>
      <line x1="7.5" y1="18" x2="28.5" y2="18" stroke="#f8fafc" stroke-width="1.2"/>
      <text x="34" y="18" fill="#f8fafc" font-size="9.6" font-weight="800" letter-spacing="1.2" font-family="${SANS}">MERIDIAN</text>
      <text x="34" y="27" fill="#60a5fa" font-size="6.2" font-weight="700" letter-spacing="1.8" font-family="${SANS}">MOBILITY</text>
    `
  };

  const inner = CUSTOM_SVG[id];
  if (inner) {
    return `<svg viewBox="0 0 116 36" class="sponsor-brand-svg" data-sponsor-logo="${id}" role="img" aria-label="${rawName || id}">${inner.trim()}</svg>`;
  }

  const fallbackWords = String(rawName || 'PARTNER').toUpperCase().replace(/[^A-Z0-9 &]/g, '').trim().split(/\s+/);
  const markText = (fallbackWords[0] || 'PARTNER').slice(0, 10);
  const subText = (fallbackWords[1] || String(sectorHint || 'OFFICIAL').slice(0, 10)).toUpperCase();
  const seedKey = `${id || rawName || 'sp'}_${sectorHint || ''}`;
  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const absH = Math.abs(h);
  const palettes = [
    ['#2ecc71', '#86efac'],
    ['#38bdf8', '#93c5fd'],
    ['#fbbf24', '#fde68a'],
    ['#f87171', '#fca5a5'],
    ['#a78bfa', '#c4b5fd'],
    ['#22d3ee', '#67e8f9'],
    ['#fb923c', '#fdba74'],
    ['#34d399', '#a7f3d0']
  ];
  const [c1, c2] = palettes[absH % palettes.length];
  const shapeIdx = (absH >> 3) % 6;
  let emblemSvg = '';
  if (shapeIdx === 0) {
    emblemSvg = `<polygon points="18,7 28,18 18,29 8,18" fill="none" stroke="${c1}" stroke-width="1.8"/><circle cx="18" cy="18" r="3" fill="${c2}"/>`;
  } else if (shapeIdx === 1) {
    emblemSvg = `<polygon points="18,7 27,12.5 27,23.5 18,29 9,23.5 9,12.5" fill="none" stroke="${c1}" stroke-width="1.7"/><polygon points="18,12 23,22 13,22" fill="${c2}" opacity="0.85"/>`;
  } else if (shapeIdx === 2) {
    emblemSvg = `<circle cx="18" cy="18" r="10" fill="none" stroke="${c1}" stroke-width="1.7"/><circle cx="18" cy="18" r="4.5" fill="none" stroke="${c2}" stroke-width="1.4"/><line x1="18" y1="8" x2="18" y2="13.5" stroke="${c1}" stroke-width="1.5"/>`;
  } else if (shapeIdx === 3) {
    emblemSvg = `<rect x="8" y="8" width="20" height="20" rx="4" fill="none" stroke="${c1}" stroke-width="1.7"/><path d="M12,22 L18,12 L24,22 Z" fill="${c2}" opacity="0.9"/>`;
  } else if (shapeIdx === 4) {
    emblemSvg = `<path d="M18,7 L27,11 L26,22 L18,29 L10,22 L9,11 Z" fill="none" stroke="${c1}" stroke-width="1.7"/><line x1="13" y1="18" x2="23" y2="18" stroke="${c2}" stroke-width="2"/>`;
  } else {
    emblemSvg = `<path d="M8,24 L15,10 L20,10 L13,24 Z" fill="${c1}"/><path d="M17,24 L24,10 L29,10 L22,24 Z" fill="${c2}" opacity="0.85"/>`;
  }
  const fontChoice = ((absH >> 6) % 2 === 0) ? SANS : SERIF;
  return `
    <svg viewBox="0 0 116 36" class="sponsor-brand-svg" data-sponsor-logo="${id || markText}" role="img" aria-label="${markText}">
      ${emblemSvg}
      <text x="35" y="17.5" fill="#f8fafc" font-size="10.2" font-weight="800" letter-spacing="0.8" font-family='${fontChoice}'>${markText}</text>
      <text x="35" y="27" fill="${c1}" font-size="6.6" font-weight="700" letter-spacing="1.4" font-family="${SANS}">${subText}</text>
    </svg>
  `.trim();
}

// ---------------------------------------------------------------------------
// 3-3. クラブカラー・柄・襟・袖・背番号連動 立体ユニフォームSVGレンダラー (H/A対応)
// ---------------------------------------------------------------------------
let _kitUniformSeq = 0;

const KIT_PARTS_CATALOG = {
  patterns: [
    { id: 'solid', label: '無地' },
    { id: 'stripes-vertical', label: '縦ストライプ' },
    { id: 'hoops', label: '横ボーダー' },
    { id: 'pinstripes', label: 'ピンストライプ' },
    { id: 'split-vertical', label: '左右2分割' },
    { id: 'halves-horizontal', label: '上下2分割' },
    { id: 'quarters', label: '4分割' },
    { id: 'sash-diagonal', label: '斜めサッシュ' },
    { id: 'diagonal-stripes', label: '斜めストライプ' },
    { id: 'center-band', label: '中央縦帯' },
    { id: 'chest-band', label: '胸一文字帯' },
    { id: 'chevron', label: 'V字シェブロン' },
    { id: 'cross', label: 'クロス十字' },
    { id: 'checkers', label: '市松チェッカー' },
    { id: 'ring', label: '首裾リング' },
    { id: 'argyle', label: 'アーガイル' },
    { id: 'lightning', label: 'ライトニング' },
    { id: 'royal-stripes', label: '金縁ストライプ' },
    { id: 'dual-sash', label: 'ダブルサッシュ' },
    { id: 'herringbone', label: 'ヘリンボーン' }
  ],
  collars: [
    { id: 'crew', label: '丸首リブ' },
    { id: 'vneck', label: 'Vネック' },
    { id: 'polo', label: '襟付きポロ' },
    { id: 'mandarin', label: 'スタンドカラー' },
    { id: 'lace', label: 'クラシック切込' },
    { id: 'double-trim', label: 'ダブルトリム襟' }
  ],
  sleeves: [
    { id: 'standard', label: '標準' },
    { id: 'cuff', label: '太袖リブ' },
    { id: 'raglan', label: 'ラグラン袖' },
    { id: 'stripe', label: '袖ライン' },
    { id: 'royal-cuff', label: '金線太袖リブ' }
  ]
};

function extractUniformBackName(playerObj) {
  const raw = String((playerObj && (playerObj.name || playerObj.fullName)) || '').trim();
  if (!raw) return '';
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  const parts = cleaned.split(' ');
  const target = parts.length >= 2 ? parts[parts.length - 1] : parts[0];
  return target.toUpperCase().slice(0, 12);
}

function resolveUniformStyleSpec(club, playerObj, options = {}) {
  const safeHex = (val, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(val || '').trim()) ? String(val).trim() : fallback);
  const kitType = (options.kitType === 'away' || options.kitType === 'third') ? options.kitType : 'home';
  let kitPrimary = '#2ecc71';
  let kitSecondary = '#ffffff';
  let kitAccent = '#f39c12';
  let shortsColor = null;
  let socksColor = null;
  let pattern = 'solid';
  let collar = 'crew';
  let sleeve = 'standard';
  let clubCode = 'FC';

  const resolvedClub = club || (playerObj && typeof findAvatarClubForPlayer === 'function' ? findAvatarClubForPlayer(playerObj) : null);
  const clubId = resolvedClub && resolvedClub.id ? resolvedClub.id : '';
  const embMap = (typeof CLUB_EMBLEM_MAP !== 'undefined' && CLUB_EMBLEM_MAP) ? CLUB_EMBLEM_MAP : {};
  const emb = (resolvedClub && resolvedClub.emblem) || (clubId && embMap[clubId]) || null;

  if (options.overrideKitSpec && typeof options.overrideKitSpec === 'object') {
    const ov = options.overrideKitSpec;
    kitPrimary = safeHex(ov.primary, kitPrimary);
    kitSecondary = safeHex(ov.secondary, kitSecondary);
    kitAccent = safeHex(ov.accent, kitSecondary);
    shortsColor = safeHex(ov.shortsColor, kitSecondary);
    socksColor = safeHex(ov.socksColor, kitPrimary);
    pattern = ov.pattern || 'solid';
    collar = ov.collar || 'crew';
    sleeve = ov.sleeve || 'standard';
  } else if (typeof resolveClubKit === 'function' && resolvedClub) {
    const kitSpec = resolveClubKit(resolvedClub);
    const sideSpec = kitSpec && (kitSpec[kitType] || kitSpec.home);
    if (sideSpec) {
      kitPrimary = safeHex(sideSpec.primary, kitPrimary);
      kitSecondary = safeHex(sideSpec.secondary, kitSecondary);
      kitAccent = safeHex(sideSpec.accent, (emb && emb.accentColor) ? safeHex(emb.accentColor, kitSecondary) : kitSecondary);
      shortsColor = safeHex(sideSpec.shortsColor, kitSecondary);
      socksColor = safeHex(sideSpec.socksColor, kitPrimary);
      if (sideSpec.pattern) pattern = sideSpec.pattern;
      if (sideSpec.collar) collar = sideSpec.collar;
      if (sideSpec.sleeve) sleeve = sideSpec.sleeve;
    }
  } else if (resolvedClub) {
    kitPrimary = safeHex(resolvedClub.primaryColor || (emb && emb.primaryColor), kitPrimary);
    kitSecondary = safeHex(resolvedClub.secondaryColor || (emb && emb.secondaryColor), kitSecondary);
  }

  if (!shortsColor) shortsColor = kitSecondary;
  if (!socksColor) socksColor = kitPrimary;

  if (!options.overrideKitSpec && emb) {
    if (!resolvedClub || !resolvedClub.kit || !(resolvedClub.kit[kitType] && resolvedClub.kit[kitType].accent)) {
      kitAccent = safeHex(emb.accentColor, kitAccent);
    }
    if (kitType === 'home' && (!resolvedClub || !resolvedClub.kit || !(resolvedClub.kit[kitType] && resolvedClub.kit[kitType].pattern)) && emb.pattern) {
      pattern = emb.pattern;
    }
    if (emb.code || emb.symbol) clubCode = String(emb.code || emb.symbol).slice(0, 4).toUpperCase();
  }
  if (resolvedClub && resolvedClub.shortCode) {
    clubCode = String(resolvedClub.shortCode).slice(0, 4).toUpperCase();
  }
  if (options.overrideCode) {
    clubCode = String(options.overrideCode).slice(0, 4).toUpperCase();
  }

  const pos = String((playerObj && (playerObj.pos || playerObj.primaryPosition)) || '').toUpperCase();
  const isGk = pos === 'GK' && options.allowGkOverride !== false;
  if (isGk) {
    const lum = typeof getColorLuminance === 'function' ? getColorLuminance(kitPrimary) : 100;
    const baseHex = lum < 90 ? '#d97706' : '#1e293b';
    const subHex = lum < 90 ? '#fef3c7' : '#38bdf8';
    return {
      primary: baseHex,
      secondary: subHex,
      accent: kitPrimary,
      shortsColor: '#111827',
      socksColor: '#111827',
      pattern: 'sleeve-split',
      collar: 'crew',
      sleeve: 'standard',
      clubCode,
      isGk: true,
      kitType
    };
  }

  return {
    primary: kitPrimary,
    secondary: kitSecondary,
    accent: kitAccent,
    shortsColor,
    socksColor,
    pattern,
    collar,
    sleeve,
    clubCode,
    isGk: false,
    kitType
  };
}

function buildClubUniformSvg(club, playerOrOpts = {}, options = {}) {
  const playerObj = playerOrOpts || {};
  const resolvedClubRef = club || (playerObj && typeof findAvatarClubForPlayer === 'function' ? findAvatarClubForPlayer(playerObj) : null);
  const spec = resolveUniformStyleSpec(resolvedClubRef, playerObj, options);
  const rawNum = options.overrideNumber !== undefined && options.overrideNumber !== null
    ? options.overrideNumber
    : (playerObj.squadNumber ?? '');
  const numStr = rawNum !== '' && rawNum !== null && rawNum !== undefined ? String(rawNum) : '-';
  const backName = options.hideName ? '' : extractUniformBackName(playerObj);

  const width = Math.max(24, Number(options.width || options.size) || 88);
  const height = Math.max(26, Number(options.height) || Math.round(width * 1.08));
  const compact = Boolean(options.compact || width < 52);
  const uid = `kit_${++_kitUniformSeq}`;

  const lum = typeof getColorLuminance === 'function'
    ? getColorLuminance(spec.primary)
    : (() => {
      const [r, g, b] = hexToRgb(spec.primary);
      return (r * 299 + g * 587 + b * 114) / 1000;
    })();
  const isBrightKit = lum >= 158;
  const numFill = isBrightKit ? '#141920' : '#f8fafc';
  const numStroke = isBrightKit ? 'rgba(255,255,255,0.88)' : 'rgba(10,14,20,0.9)';
  const nameFill = isBrightKit ? '#18202a' : '#f0f3f6';
  const nameStroke = isBrightKit ? 'rgba(255,255,255,0.72)' : 'rgba(10,14,20,0.78)';

  // -------------------------------------------------------------------------
  // 高精細 240x260 ユニフォームSVGパーツ構築（15柄・5襟・4袖・フロント/バック両対応）
  // -------------------------------------------------------------------------
  const isFront = options.viewSide === 'front';
  const darkBase = shadeHex(spec.primary, -36);
  const deepDarkBase = shadeHex(spec.primary, -50);
  const lightBase = shadeHex(spec.primary, 22);

  // 柄レイヤー構築（240x260 胴体クリップ内：全15種を左右対称・過装飾なしで精査）
  let patternHtml = '';
  let sleevePatternHtml = '';
  let leftSleeveFill = spec.primary;
  let rightSleeveFill = spec.primary;
  let leftCuffColor = spec.secondary;
  let rightCuffColor = spec.secondary;
  let sidePanelFill = darkBase;
  let sidePanelOpacity = 0.15;

  if (spec.pattern === 'stripes-vertical' || spec.pattern === 'stripes') {
    // 中心(x=120)完全対称の王道5本縦ストライプ（等幅18px・間隔18px）
    const stripeXs = [39, 75, 111, 147, 183];
    patternHtml = stripeXs.map(x => `<rect x="${x}" y="20" width="18" height="224" fill="${spec.secondary}"/>`).join('');
  } else if (spec.pattern === 'pinstripes') {
    // 中心(x=120)対称の繊細ピンストライプ（間隔10px・幅1.6px）
    const lines = [];
    for (let x = 60; x <= 180; x += 10) {
      lines.push(`<rect x="${x - 0.8}" y="20" width="1.6" height="224" fill="${spec.secondary}" opacity="0.88"/>`);
    }
    patternHtml = lines.join('');
  } else if (spec.pattern === 'hoops' || spec.pattern === 'stripes-horizontal') {
    // 均等5段フープス（幅18px・間隔18px）＋袖連続ボーダー
    const ys = [56, 92, 128, 164, 200];
    patternHtml = ys.map(y => `<rect x="48" y="${y}" width="144" height="18" fill="${spec.secondary}"/>`).join('');
    sleevePatternHtml = `
      <polygon points="34,56 64,68 58,82 28,70" fill="${spec.secondary}"/>
      <polygon points="206,56 176,68 182,82 212,70" fill="${spec.secondary}"/>
      <polygon points="20,82 52,94 47,106 15,94" fill="${spec.secondary}"/>
      <polygon points="220,82 188,94 193,106 225,94" fill="${spec.secondary}"/>
    `;
  } else if (spec.pattern === 'split-vertical') {
    // ハーフ＆ハーフ（左右2分割＋左右反転袖）
    patternHtml = `<rect x="120" y="20" width="76" height="224" fill="${spec.secondary}"/>`;
    rightSleeveFill = spec.secondary;
    rightCuffColor = spec.primary;
  } else if (spec.pattern === 'halves-horizontal') {
    // 上下2分割＋すっきり1本アクセント境界線
    patternHtml = `
      <rect x="48" y="124" width="144" height="122" fill="${spec.secondary}"/>
      <rect x="48" y="122.5" width="144" height="2.4" fill="${spec.accent}" opacity="0.92"/>
    `;
  } else if (spec.pattern === 'quarters') {
    // クォーター4分割＋対角袖配色
    patternHtml = `
      <rect x="120" y="20" width="76" height="106" fill="${spec.secondary}"/>
      <rect x="48" y="126" width="72" height="120" fill="${spec.secondary}"/>
    `;
    rightSleeveFill = spec.secondary;
    rightCuffColor = spec.primary;
  } else if (spec.pattern === 'sash-diagonal') {
    // 左肩〜右腰の王道斜めサッシュ＋両縁極細アクセントライン
    patternHtml = `
      <polygon points="56,22 90,20 194,218 160,234" fill="${spec.secondary}"/>
      <line x1="56" y1="22" x2="160" y2="234" stroke="${spec.accent}" stroke-width="2" opacity="0.92"/>
      <line x1="90" y1="20" x2="194" y2="218" stroke="${spec.accent}" stroke-width="2" opacity="0.92"/>
    `;
  } else if (spec.pattern === 'diagonal-stripes') {
    // モダン斜めストライプ（均等平行5本）
    patternHtml = `
      <g transform="rotate(-32 120 130)">
        <rect x="20" y="-10" width="220" height="18" fill="${spec.secondary}"/>
        <rect x="20" y="34" width="220" height="18" fill="${spec.secondary}"/>
        <rect x="20" y="78" width="220" height="18" fill="${spec.secondary}"/>
        <rect x="20" y="122" width="220" height="18" fill="${spec.secondary}"/>
        <rect x="20" y="166" width="220" height="18" fill="${spec.secondary}"/>
        <rect x="20" y="210" width="220" height="18" fill="${spec.secondary}"/>
      </g>
    `;
  } else if (spec.pattern === 'cross') {
    // セントジョージ十字（パルマ／インテル風クロス）
    patternHtml = `
      <rect x="106" y="20" width="28" height="224" fill="${spec.secondary}"/>
      <rect x="48" y="94" width="144" height="28" fill="${spec.secondary}"/>
      <rect x="118.5" y="20" width="3" height="224" fill="${spec.accent}" opacity="0.82"/>
      <rect x="48" y="106.5" width="144" height="3" fill="${spec.accent}" opacity="0.82"/>
    `;
  } else if (spec.pattern === 'center-band') {
    // PSG／アヤックス風 中央縦帯＋両外側極細アクセントライン
    patternHtml = `
      <rect x="98" y="20" width="44" height="224" fill="${spec.secondary}"/>
      <rect x="92" y="20" width="2.2" height="224" fill="${spec.accent}" opacity="0.94"/>
      <rect x="145.8" y="20" width="2.2" height="224" fill="${spec.accent}" opacity="0.94"/>
    `;
  } else if (spec.pattern === 'chest-band') {
    // ボカ風 胸一文字バンド（エンブレム直下）＋上下極細トリム
    patternHtml = `
      <rect x="48" y="92" width="144" height="30" fill="${spec.secondary}"/>
      <rect x="48" y="88.5" width="144" height="2.2" fill="${spec.accent}" opacity="0.95"/>
      <rect x="48" y="123.3" width="144" height="2.2" fill="${spec.accent}" opacity="0.95"/>
    `;
  } else if (spec.pattern === 'chevron') {
    // ボルドー風 シャープな2層V字シェブロン
    patternHtml = `
      <path d="M52 64 L120 108 L188 64 L188 86 L120 130 L52 86 Z" fill="${spec.secondary}"/>
      <path d="M52 90 L120 134 L188 90 L188 94.5 L120 138.5 L52 94.5 Z" fill="${spec.accent}" opacity="0.94"/>
    `;
  } else if (spec.pattern === 'checkers') {
    // 左右対称8x13市松チェッカー＋両脇ベース色パネルで引き締め
    const rects = [];
    for (let row = 0; row < 13; row++) {
      for (let col = 0; col < 8; col++) {
        if ((row + col) % 2 === 1) {
          rects.push(`<rect x="${56 + col * 16}" y="${22 + row * 16}" width="16" height="16" fill="${spec.secondary}"/>`);
        }
      }
    }
    patternHtml = rects.join('');
    sidePanelFill = spec.primary;
    sidePanelOpacity = 0.92;
  } else if (spec.pattern === 'sleeve-split') {
    // 既存クラブ（アーセナル等）およびGK用互換フォールバック
    leftSleeveFill = spec.secondary;
    rightSleeveFill = spec.secondary;
    leftCuffColor = spec.primary;
    rightCuffColor = spec.primary;
  } else if (spec.pattern === 'ring') {
    // 首裾リング：襟を邪魔しない極細ネック周りリング＋裾ダブルリングライン
    patternHtml = `
      <path d="M77 27 Q120 62 163 27" fill="none" stroke="${spec.secondary}" stroke-width="2.6" opacity="0.92"/>
      <path d="M58 223 Q120 233.5 182 223" fill="none" stroke="${spec.secondary}" stroke-width="3.6" opacity="0.92"/>
      <path d="M58 217.5 Q120 228 182 217.5" fill="none" stroke="${spec.accent}" stroke-width="1.6" opacity="0.9"/>
    `;
  } else if (spec.pattern === 'argyle') {
    // 名門クラシック・アーガイルダイヤ格子＋極細アクセントクロス
    const dPaths = [];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        const cx = 60 + col * 30 + (row % 2 === 0 ? 0 : 15);
        const cy = 36 + row * 32;
        dPaths.push(`<polygon points="${cx},${cy - 15} ${cx + 15},${cy} ${cx},${cy + 15} ${cx - 15},${cy}" fill="${spec.secondary}" opacity="0.88"/>`);
      }
    }
    patternHtml = `
      ${dPaths.join('')}
      <path d="M50 38 L190 186 M80 22 L195 144 M50 102 L176 236 M190 38 L50 186 M160 22 L45 144 M190 102 L64 236" stroke="${spec.accent}" stroke-width="1.4" opacity="0.72"/>
    `;
    sidePanelFill = spec.primary;
    sidePanelOpacity = 0.88;
  } else if (spec.pattern === 'lightning') {
    // 90s名作風シャープ・ジグザグ稲妻パターン＋アクセントエッジ
    const bands = [48, 92, 136, 180].map(y => `
      <path d="M44 ${y} L72 ${y - 16} L96 ${y + 8} L120 ${y - 16} L144 ${y + 8} L168 ${y - 16} L196 ${y} L196 ${y + 15} L168 ${y - 1} L144 ${y + 23} L120 ${y - 1} L96 ${y + 23} L72 ${y - 1} L44 ${y + 15} Z" fill="${spec.secondary}" opacity="0.93"/>
      <path d="M44 ${y + 16.5} L72 ${y + 0.5} L96 ${y + 24.5} L120 ${y + 0.5} L144 ${y + 24.5} L168 ${y + 0.5} L196 ${y + 16.5}" fill="none" stroke="${spec.accent}" stroke-width="1.8" opacity="0.88"/>
    `).join('');
    patternHtml = bands;
  } else if (spec.pattern === 'royal-stripes') {
    // 王道縦ストライプ＋全ライン両縁に極細アクセント金線
    const stripeXs = [41, 77, 113, 149, 185];
    patternHtml = stripeXs.map(x => `
      <rect x="${x}" y="20" width="14" height="224" fill="${spec.secondary}"/>
      <rect x="${x - 2}" y="20" width="1.6" height="224" fill="${spec.accent}" opacity="0.92"/>
      <rect x="${x + 14.4}" y="20" width="1.6" height="224" fill="${spec.accent}" opacity="0.92"/>
    `).join('');
  } else if (spec.pattern === 'dual-sash') {
    // 2本平行斜めサッシュ＋中央極細アクセントライン
    patternHtml = `
      <polygon points="48,22 72,20 176,222 152,234" fill="${spec.secondary}"/>
      <polygon points="84,20 108,20 202,204 184,218" fill="${spec.secondary}"/>
      <line x1="78" y1="20" x2="180" y2="218" stroke="${spec.accent}" stroke-width="2.6" opacity="0.94"/>
    `;
  } else if (spec.pattern === 'herringbone') {
    // 欧州名門ジャカード風・連続立体ヘリンボーンV字織り
    const chevrons = [46, 74, 102, 130, 158, 186, 214].map((y, idx) => `
      <path d="M48 ${y} L120 ${y + 24} L192 ${y} L192 ${y + 11} L120 ${y + 35} L48 ${y + 11} Z" fill="${spec.secondary}" opacity="${idx % 2 === 0 ? '0.92' : '0.58'}"/>
    `).join('');
    patternHtml = `
      ${chevrons}
      <path d="M48 72 L120 96 L192 72" fill="none" stroke="${spec.accent}" stroke-width="2" opacity="0.9"/>
      <path d="M48 128 L120 152 L192 128" fill="none" stroke="${spec.accent}" stroke-width="2" opacity="0.9"/>
    `;
  } else {
    // solid: 純粋な無地（余計な縦線や柄を一切入れず、生地の立体陰影のみで魅せる）
    patternHtml = '';
  }

  // 袖スタイル構築（240x260 精密配置）
  if (spec.sleeve === 'raglan') {
    leftSleeveFill = spec.secondary;
    rightSleeveFill = spec.secondary;
    leftCuffColor = spec.primary;
    rightCuffColor = spec.primary;
  }
  const cuffMainWidth = (spec.sleeve === 'cuff' || spec.sleeve === 'royal-cuff') ? 8.2 : 4.0;
  const sleeveStripeHtml = spec.sleeve === 'stripe'
    ? `
      <g opacity="0.94">
        <path d="M84 24.5 Q58 34 45 41 L18 92" fill="none" stroke="${spec.secondary}" stroke-width="2.2"/>
        <path d="M85 28.5 Q61 38 49 44.5 L22.5 94.5" fill="none" stroke="${spec.accent}" stroke-width="1.4"/>
        <path d="M86 32.5 Q64 42 53 48 L27 97" fill="none" stroke="${spec.secondary}" stroke-width="2.2"/>
        <path d="M156 24.5 Q182 34 195 41 L222 92" fill="none" stroke="${spec.secondary}" stroke-width="2.2"/>
        <path d="M155 28.5 Q179 38 191 44.5 L217.5 94.5" fill="none" stroke="${spec.accent}" stroke-width="1.4"/>
        <path d="M154 32.5 Q176 42 187 48 L213 97" fill="none" stroke="${spec.secondary}" stroke-width="2.2"/>
      </g>
    `
    : (spec.sleeve === 'royal-cuff'
      ? `
        <g opacity="0.94">
          <path d="M84 25 Q60 34.5 46 42 L20 92" fill="none" stroke="${spec.accent}" stroke-width="2.2"/>
          <path d="M156 25 Q180 34.5 194 42 L220 92" fill="none" stroke="${spec.accent}" stroke-width="2.2"/>
          <line x1="15" y1="90" x2="54" y2="108" stroke="${spec.accent}" stroke-width="2.2"/>
          <line x1="225" y1="90" x2="186" y2="108" stroke="${spec.accent}" stroke-width="2.2"/>
        </g>
      `
      : '');
  const sleeveSeamHtml = spec.sleeve === 'raglan'
    ? `
      <path d="M84 25 Q70 55 60 88" stroke="${spec.accent}" stroke-width="1.4" fill="none" opacity="0.86"/>
      <path d="M156 25 Q170 55 180 88" stroke="${spec.accent}" stroke-width="1.4" fill="none" opacity="0.86"/>
      <path d="M85.5 25.5 Q71.5 55.5 61.5 88" stroke="rgba(0,0,0,0.24)" stroke-width="0.7" fill="none"/>
      <path d="M154.5 25.5 Q168.5 55.5 178.5 88" stroke="rgba(0,0,0,0.24)" stroke-width="0.7" fill="none"/>
    `
    : `
      <path d="M62 35 Q64 62 60 89" stroke="rgba(0,0,0,0.28)" stroke-width="1.1" fill="none"/>
      <path d="M63.2 35 Q65.2 62 61.2 89" stroke="rgba(255,255,255,0.10)" stroke-width="0.6" fill="none"/>
      <path d="M178 35 Q176 62 180 89" stroke="rgba(0,0,0,0.28)" stroke-width="1.1" fill="none"/>
      <path d="M176.8 35 Q174.8 62 178.8 89" stroke="rgba(255,255,255,0.10)" stroke-width="0.6" fill="none"/>
    `;

  // 襟型構築（240x260 引き締まった立体首元・ネックテープ付き）
  let collarHtml = '';
  if (isFront) {
    const innerNeckDetail = !compact
      ? `
        <path d="M89 26 Q120 20.5 151 26" fill="none" stroke="${deepDarkBase}" stroke-width="3.8" opacity="0.88"/>
        <path d="M95 26.5 Q120 22.8 145 26.5" fill="none" stroke="${spec.accent}" stroke-width="1.3" opacity="0.75"/>
        <rect x="114.5" y="29" width="11" height="2.8" rx="1" fill="#ffffff" opacity="0.22"/>
      `
      : '';
    if (spec.collar === 'vneck') {
      // クロスオーバー立体Vネック
      collarHtml = `
        <path d="M85 24.5 Q120 17.5 155 24.5 L120 59 Z" fill="#0c1016"/>
        ${innerNeckDetail}
        <path d="M83.5 24.8 L123 59" fill="none" stroke="${spec.secondary}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M156.5 24.8 L117 59" fill="none" stroke="${spec.secondary}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M85.5 25 L120 56 L154.5 25" fill="none" stroke="${spec.accent}" stroke-width="1.2" stroke-linejoin="round"/>
      `;
    } else if (spec.collar === 'polo') {
      // 立体折り返しポロ襟＋前立てプラケット＋2ボタン
      collarHtml = `
        <path d="M85 24.5 Q120 17.5 155 24.5 Q120 44 85 24.5 Z" fill="#0c1016"/>
        ${innerNeckDetail}
        <rect x="115.5" y="36" width="9" height="31" rx="1.4" fill="${spec.secondary}" stroke="rgba(0,0,0,0.34)" stroke-width="0.8"/>
        <line x1="117.3" y1="37" x2="117.3" y2="66" stroke="${spec.accent}" stroke-width="0.8" opacity="0.85"/>
        <circle cx="120" cy="47.5" r="1.9" fill="#161b22" stroke="rgba(255,255,255,0.25)" stroke-width="0.5"/>
        <circle cx="120" cy="58.5" r="1.9" fill="#161b22" stroke="rgba(255,255,255,0.25)" stroke-width="0.5"/>
        <path d="M82 25.5 L90 20 L119 39 L101 51.5 Z" fill="rgba(0,0,0,0.22)" transform="translate(0,2)"/>
        <path d="M158 25.5 L150 20 L121 39 L139 51.5 Z" fill="rgba(0,0,0,0.22)" transform="translate(0,2)"/>
        <path d="M82 24.8 L89.5 19.8 L119 38.5 L101 50.5 Z" fill="${spec.secondary}" stroke="rgba(0,0,0,0.34)" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M158 24.8 L150.5 19.8 L121 38.5 L139 50.5 Z" fill="${spec.secondary}" stroke="rgba(0,0,0,0.34)" stroke-width="0.8" stroke-linejoin="round"/>
        <line x1="84.5" y1="27" x2="101.2" y2="48" stroke="${spec.accent}" stroke-width="1.2" opacity="0.9"/>
        <line x1="155.5" y1="27" x2="138.8" y2="48" stroke="${spec.accent}" stroke-width="1.2" opacity="0.9"/>
      `;
    } else if (spec.collar === 'mandarin') {
      // モダンスタンドカラー＋極細トップライン＋1ボタン前立て
      collarHtml = `
        <path d="M85 24.5 Q120 17.5 155 24.5 Q120 42 85 24.5 Z" fill="#0c1016"/>
        ${innerNeckDetail}
        <rect x="116" y="37" width="8" height="21" rx="1.4" fill="${spec.secondary}" stroke="rgba(0,0,0,0.32)" stroke-width="0.8"/>
        <circle cx="120" cy="48" r="1.8" fill="#161b22" stroke="rgba(255,255,255,0.25)" stroke-width="0.5"/>
        <path d="M84 25 Q120 43 156 25 L153.5 16.5 Q120 30.5 86.5 16.5 Z" fill="${spec.secondary}" stroke="rgba(0,0,0,0.32)" stroke-width="0.8"/>
        <path d="M86 19 Q120 32.5 154 19" fill="none" stroke="${spec.accent}" stroke-width="1.3" opacity="0.92"/>
      `;
    } else if (spec.collar === 'lace') {
      // クラシカルレースアップ襟
      collarHtml = `
        <path d="M85 24.5 Q120 17.5 155 24.5 Q120 45 85 24.5 Z" fill="#0c1016"/>
        ${innerNeckDetail}
        <path d="M83.5 25 Q120 48 156.5 25" fill="none" stroke="${spec.secondary}" stroke-width="4.2" stroke-linecap="round"/>
        <polygon points="116,37 124,37 122,72 118,72" fill="#0c1016"/>
        <line x1="114.8" y1="37.5" x2="117" y2="72" stroke="${spec.secondary}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="125.2" y1="37.5" x2="123" y2="72" stroke="${spec.secondary}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="115.5" y1="43.5" x2="124.5" y2="50.5" stroke="${spec.accent}" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="124.5" y1="43.5" x2="115.5" y2="50.5" stroke="${spec.accent}" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="116.2" y1="53.5" x2="123.8" y2="60.5" stroke="${spec.accent}" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="123.8" y1="53.5" x2="116.2" y2="60.5" stroke="${spec.accent}" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="117" y1="63.5" x2="123" y2="68.5" stroke="${spec.accent}" stroke-width="1.2" stroke-linecap="round"/>
      `;
    } else if (spec.collar === 'double-trim') {
      // リッチな二重装飾リブ襟（サブ＋アクセント＋深Vインサート）
      collarHtml = `
        <path d="M84 24.5 Q120 17 156 24.5 L120 56 Z" fill="#0c1016"/>
        ${innerNeckDetail}
        <path d="M82 25 Q120 53 158 25" fill="none" stroke="${spec.secondary}" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M84.5 25 Q120 49 155.5 25" fill="none" stroke="${spec.accent}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M87.5 25 Q120 44.5 152.5 25" fill="none" stroke="${spec.secondary}" stroke-width="1.2" stroke-linecap="round" opacity="0.85"/>
        <polygon points="116,44 124,44 120,57" fill="${spec.accent}" opacity="0.92"/>
      `;
    } else {
      // crew（すっきり二重リブ丸首）
      collarHtml = `
        <path d="M85 24.5 Q120 17.5 155 24.5 Q120 49 85 24.5 Z" fill="#0c1016"/>
        ${innerNeckDetail}
        <path d="M83.5 25 Q120 50.5 156.5 25" fill="none" stroke="${spec.secondary}" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M86 25 Q120 46.5 154 25" fill="none" stroke="${spec.accent}" stroke-width="1.2" stroke-linecap="round" opacity="0.92"/>
      `;
    }
  } else {
    // 背面襟（背番号・シネマティック用）
    collarHtml = `
      <path d="M85 24.5 Q120 37 155 24.5 Q120 16.5 85 24.5 Z" fill="#0c1016"/>
      <path d="M83.5 25 Q120 38.5 156.5 25" fill="none" stroke="${spec.secondary}" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M86.5 24 Q120 34.5 153.5 24" fill="none" stroke="${spec.accent}" stroke-width="1.2" stroke-linecap="round" opacity="0.92"/>
    `;
  }

  // フロント側：左胸エンブレム（繊細なサイズ感）＋右胸メーカーマーク＋右裾オーセンティックパッチ
  let frontChestHtml = '';
  if (isFront && !compact) {
    const embConf = options.emblemConfig
      || (typeof resolveClubEmblemConfig === 'function' && resolvedClubRef ? resolveClubEmblemConfig(resolvedClubRef) : null);
    let crestSvg = '';
    if (embConf && typeof getClubEmblemSvgFromConfig === 'function') {
      const rawEmbSvg = getClubEmblemSvgFromConfig(embConf, 23, 'uniform-chest-emblem');
      crestSvg = rawEmbSvg.replace('<svg ', '<svg x="139" y="61" ');
    } else {
      crestSvg = `<circle cx="150" cy="72" r="8.5" fill="${spec.accent}" stroke="${spec.secondary}" stroke-width="1.4"/>`;
    }
    const brandMarkColor = isBrightKit ? '#161c24' : '#f8fafc';
    frontChestHtml = `
      <g filter="url(#${uid}_crest_shadow)">${crestSvg}</g>
      <g opacity="0.9">
        <polygon points="78,75 88,68.5 96.5,68.5 85.5,77.5" fill="${brandMarkColor}"/>
        <polygon points="83,78.5 91.5,72.5 98.5,72.5 89.5,80" fill="${spec.accent}"/>
      </g>
      <g opacity="0.48">
        <rect x="155" y="216" width="15" height="6" rx="1.4" fill="#0c1016" stroke="${spec.accent}" stroke-width="0.6"/>
        <line x1="158" y1="219" x2="167" y2="219" stroke="${brandMarkColor}" stroke-width="1"/>
      </g>
    `;
  }

  // 背面ネーム＆背番号（240x260 スケール）
  const numFontSize = numStr.length >= 2 ? (compact ? 84 : 80) : (compact ? 92 : 88);
  const numY = compact ? 160 : 162;
  const nameFontSize = backName.length > 9 ? 17 : 19.5;
  const nameHtml = (!isFront && !compact && backName)
    ? `<text x="120" y="74" text-anchor="middle" fill="${nameFill}" stroke="${nameStroke}" stroke-width="3.8" paint-order="stroke fill" font-size="${nameFontSize}" font-weight="800" letter-spacing="2.2" font-family="'Barlow Condensed','Roboto Mono',sans-serif">${backName}</text>`
    : '';
  const backNumberHtml = !isFront
    ? `<text x="120" y="${numY}" text-anchor="middle" fill="${numFill}" stroke="${numStroke}" stroke-width="${compact ? 5.6 : 6.4}" paint-order="stroke fill" font-size="${numFontSize}" font-weight="900" letter-spacing="-1" font-family="'Barlow Condensed','Roboto Mono',sans-serif">${numStr}</text>`
    : '';
  const codeBadgeHtml = (!isFront && !compact)
    ? `<text x="120" y="204" text-anchor="middle" fill="${spec.accent}" stroke="rgba(10,14,20,0.75)" stroke-width="2.6" paint-order="stroke fill" font-size="13.5" font-weight="800" letter-spacing="3.2" font-family="'Barlow Condensed',monospace" opacity="0.92">${spec.clubCode}</text>`
    : '';

  const showFullKit = Boolean(options.showFullKit);
  const kitTypeLabel = spec.kitType === 'away' ? 'AWAY' : (spec.kitType === 'third' ? '3RD' : 'HOME');
  const cls = ['club-uniform-svg', isFront ? 'is-front-view' : 'is-back-view', showFullKit ? 'is-full-kit' : '', options.extraClass || ''].filter(Boolean).join(' ');
  const ariaLabel = isFront
    ? `${spec.clubCode} ユニフォーム (${kitTypeLabel}) フロント`
    : `${spec.clubCode} ユニフォーム (${kitTypeLabel}) #${numStr}`;

  // 240x260 スタイリッシュなアスレチック・プロシルエット（全身時は 240x436）
  const bodyPathD = 'M84 24.5 Q120 33 156 24.5 Q176 28.5 194 38 L224 96 Q209 107 192 112 L180 88 Q177 152 181 232 Q120 243 59 232 Q63 152 60 88 L48 112 Q31 107 16 96 L46 38 Q64 28.5 84 24.5 Z';
  const torsoPathD = 'M84 24.5 Q120 33 156 24.5 L182 34 L181 232 Q120 243 59 232 L58 34 Z';
  const shortsPathD = 'M64 252 Q120 258 176 252 L188 335 Q158 344 127 337 L120 303 L113 337 Q82 344 52 335 Z';
  const leftSockPathD = 'M77 354 L106 354 L104 409 Q103 422 92 422 L73 422 Q64 422 66 413 L75 404 Z';
  const rightSockPathD = 'M134 354 L163 354 L165 404 L174 413 Q176 422 167 422 L148 422 Q137 422 136 409 Z';
  const viewBoxStr = showFullKit ? '0 0 240 436' : '0 0 240 260';

  const shortsSocksHtml = showFullKit ? `
      <g filter="url(#${uid}_drop)">
        <!-- ズボン（ショートパンツ） -->
        <g clip-path="url(#${uid}_shorts)">
          <rect x="48" y="248" width="144" height="102" fill="${spec.shortsColor}"/>
          <!-- ウエストゴム帯 -->
          <path d="M62 252 Q120 258 178 252 L179 266 Q120 272 61 266 Z" fill="rgba(0,0,0,0.16)"/>
          <path d="M62 265 Q120 271 178 265" stroke="rgba(255,255,255,0.14)" stroke-width="1" fill="none"/>
          <!-- 中央立体シーム＆裾ステッチ -->
          <path d="M120 267 L120 304" stroke="rgba(0,0,0,0.28)" stroke-width="1.4" fill="none"/>
          <path d="M52 329 Q82 338 113 331" stroke="rgba(0,0,0,0.24)" stroke-width="1.1" stroke-dasharray="3 2" fill="none"/>
          <path d="M127 331 Q158 338 188 329" stroke="rgba(0,0,0,0.24)" stroke-width="1.1" stroke-dasharray="3 2" fill="none"/>
          <rect x="48" y="248" width="144" height="102" fill="url(#${uid}_shade3d)" opacity="0.82"/>
          <rect x="48" y="248" width="144" height="102" fill="url(#${uid}_vert3d)" opacity="0.65"/>
        </g>
        <path d="${shortsPathD}" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="1.4" stroke-linejoin="round"/>

        <!-- ソックス（左右一対） -->
        <g clip-path="url(#${uid}_sock_l)">
          <rect x="62" y="350" width="48" height="76" fill="${spec.socksColor}"/>
          <rect x="62" y="354" width="48" height="10" fill="rgba(0,0,0,0.16)"/>
          <path d="M75 365 L107 365" stroke="rgba(255,255,255,0.18)" stroke-width="1.2" fill="none"/>
          <rect x="62" y="350" width="48" height="76" fill="url(#${uid}_shade3d)" opacity="0.68"/>
        </g>
        <path d="${leftSockPathD}" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="1.3" stroke-linejoin="round"/>

        <g clip-path="url(#${uid}_sock_r)">
          <rect x="130" y="350" width="48" height="76" fill="${spec.socksColor}"/>
          <rect x="130" y="354" width="48" height="10" fill="rgba(0,0,0,0.16)"/>
          <path d="M133 365 L165 365" stroke="rgba(255,255,255,0.18)" stroke-width="1.2" fill="none"/>
          <rect x="130" y="350" width="48" height="76" fill="url(#${uid}_shade3d)" opacity="0.68"/>
        </g>
        <path d="${rightSockPathD}" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="1.3" stroke-linejoin="round"/>
      </g>
  ` : '';

  // 脇下の通気レーザーホール（極小ドット列・非コンパクト時のみ）
  const ventDotsHtml = !compact
    ? [108, 118, 128, 138, 148, 158].map(y => `
        <circle cx="62.5" cy="${y}" r="0.85" fill="#000000" opacity="0.22"/>
        <circle cx="177.5" cy="${y}" r="0.85" fill="#000000" opacity="0.22"/>
      `).join('')
    : '';

  // 自然な布じわ＆立体ハイライト（非コンパクト時に繊細描写）
  const foldsHtml = !compact
    ? `
      <!-- 鎖骨・胸元の立体ハイライト -->
      <path d="M72 52 Q94 60 110 56" stroke="${lightBase}" stroke-width="2" fill="none" opacity="0.16" stroke-linecap="round"/>
      <path d="M168 52 Q146 60 130 56" stroke="${lightBase}" stroke-width="2" fill="none" opacity="0.12" stroke-linecap="round"/>
      <!-- 脇下からのリアルな斜めテンションじわ -->
      <path d="M62 94 Q75 104 69 124" stroke="rgba(0,0,0,0.16)" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M64.5 95 Q77 105 71 124" stroke="rgba(255,255,255,0.06)" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M63 108 Q82 118 76 136" stroke="rgba(0,0,0,0.10)" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="M178 94 Q165 104 171 124" stroke="rgba(0,0,0,0.18)" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M175.5 95 Q163 105 169 124" stroke="rgba(255,255,255,0.06)" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M177 108 Q158 118 164 136" stroke="rgba(0,0,0,0.11)" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <!-- 腹部・裾の柔らかなドレープ陰影 -->
      <path d="M84 182 Q91 206 87 232" stroke="rgba(0,0,0,0.10)" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M156 182 Q149 206 153 232" stroke="rgba(0,0,0,0.12)" stroke-width="2" fill="none" stroke-linecap="round"/>
    `
    : '';

  return `
    <svg class="${cls}" viewBox="${viewBoxStr}" width="${width}" height="${height}" role="img" aria-label="${ariaLabel}">
      <defs>
        <clipPath id="${uid}_body">
          <path d="${bodyPathD}"/>
        </clipPath>
        <clipPath id="${uid}_torso">
          <path d="${torsoPathD}"/>
        </clipPath>
        ${showFullKit ? `
        <clipPath id="${uid}_shorts">
          <path d="${shortsPathD}"/>
        </clipPath>
        <clipPath id="${uid}_sock_l">
          <path d="${leftSockPathD}"/>
        </clipPath>
        <clipPath id="${uid}_sock_r">
          <path d="${rightSockPathD}"/>
        </clipPath>` : ''}
        <pattern id="${uid}_weave" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5 L5 0 M-1 1 L1 -1 M4 6 L6 4" stroke="#ffffff" stroke-width="0.5" opacity="0.035"/>
        </pattern>
        <radialGradient id="${uid}_chest_light" cx="46%" cy="32%" r="48%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.14"/>
          <stop offset="55%" stop-color="#ffffff" stop-opacity="0.02"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${uid}_shade3d" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.42"/>
          <stop offset="15%" stop-color="#000000" stop-opacity="0.14"/>
          <stop offset="36%" stop-color="#ffffff" stop-opacity="0.10"/>
          <stop offset="56%" stop-color="#ffffff" stop-opacity="0.04"/>
          <stop offset="82%" stop-color="#000000" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.45"/>
        </linearGradient>
        <linearGradient id="${uid}_vert3d" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.14"/>
          <stop offset="18%" stop-color="#ffffff" stop-opacity="0.02"/>
          <stop offset="76%" stop-color="#000000" stop-opacity="0.07"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.34"/>
        </linearGradient>
        <filter id="${uid}_drop" x="-15%" y="-10%" width="130%" height="130%">
          <feDropShadow dx="0" dy="8" stdDeviation="6.5" flood-color="#000000" flood-opacity="0.52"/>
        </filter>
        <filter id="${uid}_crest_shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="1" flood-color="#000000" flood-opacity="0.48"/>
        </filter>
      </defs>

      <g filter="url(#${uid}_drop)">
        <!-- ベースシルエット -->
        <g clip-path="url(#${uid}_body)">
          <rect x="0" y="0" width="240" height="260" fill="${spec.primary}"/>
          <!-- 左右袖ベース -->
          <polygon points="10,98 44,34 86,22 64,120 44,116" fill="${leftSleeveFill}"/>
          <polygon points="230,98 196,34 154,22 176,120 196,116" fill="${rightSleeveFill}"/>
          ${sleevePatternHtml}
          <!-- 胴体柄 -->
          <g clip-path="url(#${uid}_torso)">
            ${patternHtml}
          </g>
          <!-- 脇サイドメッシュパネル＆通気ドット -->
          <path d="M60 88 Q67 154 65 234 L57 234 L57 88 Z" fill="${sidePanelFill}" opacity="${sidePanelOpacity}"/>
          <path d="M180 88 Q173 154 175 234 L183 234 L183 88 Z" fill="${sidePanelFill}" opacity="${sidePanelOpacity}"/>
          <path d="M65.5 92 Q67.5 154 65.5 232" stroke="rgba(0,0,0,0.22)" stroke-width="0.8" stroke-dasharray="3 2.5" fill="none"/>
          <path d="M174.5 92 Q172.5 154 174.5 232" stroke="rgba(0,0,0,0.22)" stroke-width="0.8" stroke-dasharray="3 2.5" fill="none"/>
          ${ventDotsHtml}
          <!-- 微細スポーツメッシュ織り質感 -->
          ${!compact ? `<rect x="0" y="0" width="240" height="260" fill="url(#${uid}_weave)"/>` : ''}
          <!-- 肩・袖シーム＆袖ライン -->
          ${sleeveSeamHtml}
          ${sleeveStripeHtml}
          <!-- 袖口立体ダブルリブカフス -->
          <path d="M15 92.5 Q31 103.5 49 109.5" stroke="${leftCuffColor}" stroke-width="${cuffMainWidth}" fill="none" opacity="0.96"/>
          <path d="M17 88.5 Q32.5 99 50 105" stroke="${spec.accent}" stroke-width="1.6" fill="none" opacity="0.92"/>
          <path d="M225 92.5 Q209 103.5 191 109.5" stroke="${rightCuffColor}" stroke-width="${cuffMainWidth}" fill="none" opacity="0.96"/>
          <path d="M223 88.5 Q207.5 99 190 105" stroke="${spec.accent}" stroke-width="1.6" fill="none" opacity="0.92"/>
          <!-- 裾ダブルステッチ -->
          <path d="M58 231 Q120 241.5 182 231" stroke="${spec.secondary}" stroke-width="2.4" fill="none" opacity="0.78"/>
          <path d="M59 225.5 Q120 236 181 225.5" stroke="rgba(0,0,0,0.26)" stroke-width="0.9" stroke-dasharray="3.2 2.2" fill="none"/>
          <path d="M59 227.5 Q120 238 181 227.5" stroke="rgba(255,255,255,0.10)" stroke-width="0.7" stroke-dasharray="3.2 2.2" fill="none"/>
          <!-- 多層立体シェーディング＆自然な布じわ -->
          <rect x="0" y="0" width="240" height="260" fill="url(#${uid}_chest_light)"/>
          <rect x="0" y="0" width="240" height="260" fill="url(#${uid}_shade3d)"/>
          <rect x="0" y="0" width="240" height="260" fill="url(#${uid}_vert3d)"/>
          ${foldsHtml}
        </g>

        <!-- 立体襟リブ -->
        ${collarHtml}

        <!-- 外周の極細リムハイライト -->
        <path d="${bodyPathD}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.4" stroke-linejoin="round"/>

        <!-- 前面エンブレム・マーク / 背面ネーム・背番号 -->
        ${frontChestHtml}
        ${nameHtml}
        ${backNumberHtml}
        ${codeBadgeHtml}
      </g>
      ${shortsSocksHtml}
    </svg>
  `.trim();
}

if (typeof window !== 'undefined') {
  window.KIT_PARTS_CATALOG = KIT_PARTS_CATALOG;
  window.resolveUniformStyleSpec = resolveUniformStyleSpec;
  window.buildClubUniformSvg = buildClubUniformSvg;
  window.clearAvatarCache = clearAvatarCache;
}
