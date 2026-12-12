import type { HintLanguage } from "../../lib/i18n";

export const HISTORY_RECOVERY_COPY: Record<HintLanguage, { offline: string; noLocal: string; detailError: string }> = {
  en: {
    noLocal: "No saved letters or questions on this device.",
    offline: "You’re offline. You can still open saved letters on this device. Reconnect to load the rest of History.",
    detailError: "Couldn’t load this saved letter. Please try again.",
  },
  zh: {
    noLocal: "此设备上没有已保存的来信或问题。",
    offline: "你目前处于离线状态，仍可打开此设备上已保存的来信。联网后可加载其余历史记录。",
    detailError: "暂时无法加载这封已保存的来信，请重试。",
  },
  es: {
    noLocal: "No hay cartas guardadas ni preguntas en este dispositivo.",
    offline: "Sin conexión. Puedes abrir las cartas guardadas en este dispositivo. Vuelve a conectarte para ver el resto del historial.",
    detailError: "No se pudo cargar esta carta guardada. Inténtalo de nuevo.",
  },
  ja: {
    noLocal: "この端末に保存した手紙や質問はありません。",
    offline: "オフラインです。この端末に保存した手紙は開けます。再接続すると残りの履歴も表示されます。",
    detailError: "保存した手紙を読み込めませんでした。もう一度お試しください。",
  },
  ko: {
    noLocal: "이 기기에 저장한 편지나 질문이 없어요.",
    offline: "오프라인이에요. 이 기기에 저장한 편지는 열 수 있어요. 다시 연결하면 나머지 기록도 볼 수 있어요.",
    detailError: "저장한 편지를 불러오지 못했어요. 다시 시도해 주세요.",
  },
};
