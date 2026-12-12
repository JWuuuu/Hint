import type { HintLanguage } from "../../../lib/i18n";
import { translateText } from "../../../lib/LocalizedText";
import type { TarotCardBackChoice } from "./cardBacks";

const column = { en: 0, zh: 1, es: 2, ja: 3, ko: 4 } as const;

// Keep spoken names independent of the filenames used in saved rooms.
// Some designs share the same short caption, even within a single set.
const designs = [
  ["Sky Deck", "星空牌组", "Cielo celeste", "星空のデッキ", "별하늘 덱"],
  ["Original Sky", "初始星空", "Cielo original", "始まりの空", "처음의 하늘"],
  ["Star Orbit", "星轨", "Órbita estelar", "星の軌道", "별의 궤도"],
  ["Moon Tide", "月潮", "Marea lunar", "月の潮", "달의 물결"],
  ["Flame Heart", "焰心", "Corazón de fuego", "炎の心", "불꽃의 심장"],
  ["Earth Breath", "大地之息", "Aliento de la tierra", "大地の息吹", "대지의 숨결"],
  ["Dawn Gate", "黎明之门", "Puerta del alba", "夜明けの門", "새벽의 문"],
  ["Fate Wheel", "命运之轮", "Rueda del destino", "運命の輪", "운명의 수레바퀴"],
  ["Guiding Star", "指引之星", "Estrella guía", "導きの星", "길잡이별"],
  ["Infinite Realm", "无尽之境", "Reino infinito", "無限の世界", "무한의 세계"],
  ["Earth Relic", "大地遗迹", "Reliquia de la tierra", "大地の遺物", "대지의 유물"],
  ["Minimal Ivory", "极简象牙白", "Marfil minimalista", "シンプルな象牙色", "미니멀 아이보리"],
  ["Minimal Moon", "极简月亮", "Luna minimalista", "シンプルな月", "미니멀 달"],
  ["Minimal Earth", "极简大地", "Tierra minimalista", "シンプルな大地", "미니멀 대지"],
  ["Minimal Sky", "极简天空", "Cielo minimalista", "シンプルな空", "미니멀 하늘"],
  ["Water Element", "水元素", "Elemento agua", "水の元素", "물의 원소"],
  ["Fire Element", "火元素", "Elemento fuego", "火の元素", "불의 원소"],
  ["Earth Element", "土元素", "Elemento tierra", "地の元素", "흙의 원소"],
  ["Air Element", "风元素", "Elemento aire", "風の元素", "바람의 원소"],
  ["Celestial Compass", "星空罗盘", "Brújula celeste", "星の羅針盤", "천체 나침반"],
  ["Radiant Portal", "光之门", "Portal de luz", "光の扉", "빛의 문"],
  ["Earth Crystal", "水晶山", "Montaña de cristal", "水晶の山", "수정 산"],
  ["Flame Sigil", "火焰印记", "Sello de fuego", "炎の紋章", "불꽃의 문장"],
  ["Moonlit Water", "月光水面", "Agua bajo la luna", "月光の水面", "달빛 수면"],
  ["Deep Space", "深空轨道", "Órbita espacial", "深宇宙の軌道", "심우주 궤도"],
  ["Dark Lilac", "深紫丁香", "Lilas oscuras", "深紫のライラック", "짙은 라일락"],
  ["Ivory Botanical", "象牙白植物", "Botánica marfil", "象牙色の植物", "아이보리 식물"],
  ["Dusty Rose", "烟粉玫瑰", "Rosa empolvada", "くすみピンクの花", "더스티 로즈"],
  ["Ornate Pink", "粉色繁花星", "Estrella floral rosa", "桃色の花と星", "분홍 꽃과 별"],
] as const;

export function cardBackLabel(back: TarotCardBackChoice, language: HintLanguage) {
  const index = column[language];
  const design = designs.find(row => back.label.startsWith(row[0]));
  if (design) {
    const premium = ["rich", "浓彩版", "edición intensa", "濃彩版", "진한 색상"];
    return back.label.includes(" Rich ") ? design[index] + ", " + premium[index] : design[index];
  }

  const sign = translateText(back.label.split(" ")[0]!, language);
  const version = back.label.includes(" Early ") ? ["early", "初版", "primera edición", "初版", "초판"]
    : back.label.endsWith(" Minimal") ? ["minimal", "极简版", "minimalista", "シンプル版", "미니멀"]
    : ["classic", "经典版", "clásica", "クラシック版", "클래식"];
  return sign + ", " + version[index];
}
