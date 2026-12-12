import type { HintLanguage } from "../../lib/i18n";

const copy = {
  title: ["Share this moment", "分享这一刻", "Comparte este momento", "この瞬間をシェア", "이 순간 공유하기"],
  banner: ["Share screenshot", "分享截图", "Compartir captura", "スクリーンショットを共有", "스크린샷 공유"],
  share: ["Share to…", "分享到…", "Compartir en…", "共有先を選ぶ", "공유하기"],
  places: ["Messages, AirDrop, Mail…", "信息、隔空投送、邮件等", "Mensajes, AirDrop, Mail…", "メッセージ、AirDrop、メールなど", "메시지, AirDrop, Mail 등"],
  print: ["Print as receipt", "打印成小票", "Imprimir recibo", "レシートにする", "영수증으로 인쇄"],
  link: ["Copy result link", "复制结果链接", "Copiar enlace al resultado", "結果のリンクをコピー", "결과 링크 복사"],
  download: ["Copy Hint link", "复制 Hint 下载链接", "Copiar enlace de Hint", "Hint のリンクをコピー", "Hint 링크 복사"],
  copied: ["Link copied", "链接已复制", "Enlace copiado", "リンクをコピーしました", "링크를 복사했어요"],
  check: ["Check the image for private details before sharing.", "分享前请检查图片中的隐私信息。", "Revisa si la imagen contiene datos privados antes de compartirla.", "共有する前に画像に個人情報がないかご確認ください。", "공유하기 전에 이미지에 개인 정보가 있는지 확인하세요."],
  detail: ["The link opens the cards in Hint or goes to the download page. Your question stays private.", "链接可在 Hint 中打开牌面，或前往下载页。不会分享你的问题。", "El enlace abre las cartas en Hint o la página de descarga. Tu pregunta es privada.", "リンクから Hint のカードかダウンロードページが開きます。質問は共有されません。", "링크를 열면 Hint에서 카드가 보이거나 다운로드 페이지로 이동해요. 질문은 공유되지 않아요."],
  received: ["A reading from Hint", "来自 Hint 的解读", "Una lectura de Hint", "Hint からのリーディング", "Hint에서 온 리딩"],
  failed: ["This screenshot is unavailable. Take another one.", "截图不可用，请重新截图。", "Captura no disponible. Haz otra.", "もう一度スクリーンショットを撮ってください。", "스크린샷을 다시 찍어 주세요."],
  copyError: ["Couldn’t copy the link.", "无法复制链接。", "No se pudo copiar el enlace.", "リンクをコピーできませんでした。", "링크를 복사할 수 없어요."],
} as const;

export function screenshotText(language: HintLanguage, key: keyof typeof copy) {
  return copy[key][{ en: 0, zh: 1, es: 2, ja: 3, ko: 4 }[language]];
}
