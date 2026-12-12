import type { HintLanguage } from "../../lib/i18n";

type HistoryCopy = {
  daily: string;
  questions: string;
  openReading: string;
  openQuestion: string;
  filter: string;
  previousFilters: string;
  nextFilters: string;
  astrologyTools: string;
};

export const HISTORY_COPY: Record<HintLanguage, HistoryCopy> = {
  en: {
    daily: "Daily", questions: "Questions", openReading: "Open saved letter", openQuestion: "Open question",
    filter: "Filter saved letters and questions", previousFilters: "Show previous filters", nextFilters: "Show more filters",
    astrologyTools: "Shortcuts to Astrology tools",
  },
  zh: {
    daily: "每日", questions: "提问", openReading: "打开已保存的来信", openQuestion: "查看问题",
    filter: "筛选已保存的来信和问题", previousFilters: "显示前面的筛选项", nextFilters: "显示更多筛选项",
    astrologyTools: "占星工具快捷入口",
  },
  es: {
    daily: "Diarias", questions: "Preguntas", openReading: "Abrir carta guardada", openQuestion: "Abrir pregunta",
    filter: "Filtrar cartas guardadas y preguntas", previousFilters: "Mostrar filtros anteriores", nextFilters: "Mostrar más filtros",
    astrologyTools: "Accesos a las herramientas de astrología",
  },
  ja: {
    daily: "デイリー", questions: "質問", openReading: "保存した手紙を開く", openQuestion: "質問を見る",
    filter: "保存した手紙と質問を絞り込む", previousFilters: "前の絞り込みを表示", nextFilters: "ほかの絞り込みを表示",
    astrologyTools: "占星術ツールへのショートカット",
  },
  ko: {
    daily: "오늘의 카드", questions: "질문", openReading: "저장한 편지 열기", openQuestion: "질문 보기",
    filter: "저장한 편지와 질문 필터링", previousFilters: "이전 필터 보기", nextFilters: "더 많은 필터 보기",
    astrologyTools: "점성술 도구 바로가기",
  },
};

export const HISTORY_LOCALES: Record<HintLanguage, string> = { en: "en-US", zh: "zh-CN", es: "es-ES", ja: "ja-JP", ko: "ko-KR" };
