import type { HintLanguage } from "../../lib/i18n";

// Keep each little letter together so its place survives a language change.
export const guideNotes: Record<HintLanguage, string>[] = [
  {
    en: "I tucked a star into your pocket.",
    zh: "我在你口袋里藏了一颗星星。",
    es: "Te guardé una estrella en el bolsillo.",
    ja: "ポケットに星をひとつ、しのばせたよ。",
    ko: "주머니에 별 하나를 살짝 넣어 뒀어요.",
  },
  {
    en: "The moon asked how you’ve been.",
    zh: "月亮托我问问，你最近好吗？",
    es: "La luna me preguntó cómo te va.",
    ja: "月がね、元気にしてる？って。",
    ko: "달이 안부를 물어 왔어요.",
  },
  {
    en: "I saved you a seat by the sky.",
    zh: "我在天边给你留了个位子。",
    es: "Te guardé un sitio junto al cielo.",
    ja: "空のそばに、君の席をとっておいたよ。",
    ko: "하늘 곁에 자리를 하나 비워 뒀어요.",
  },
  {
    en: "Five little knocks. I’m here.",
    zh: "轻轻敲了五下。我在呢。",
    es: "Cinco toquecitos. Aquí estoy.",
    ja: "小さなノックが5回。ここにいるよ。",
    ko: "작은 노크 다섯 번. 저 여기 있어요.",
  },
  {
    en: "A little quiet, just for you.",
    zh: "送你一小段安静的时光。",
    es: "Un ratito de calma para ti.",
    ja: "君だけに、静かなひとときを。",
    ko: "잠깐의 고요를 선물할게요.",
  },
  {
    en: "Your letter smells like rain.",
    zh: "你的信里有雨后的味道。",
    es: "Tu carta huele a lluvia.",
    ja: "君の手紙、雨のにおいがするね。",
    ko: "편지에서 비 냄새가 나요.",
  },
  {
    en: "I left the sky’s porch light on.",
    zh: "天上的那盏门灯，我给你留着呢。",
    es: "Te dejé encendida la luz del cielo.",
    ja: "空の玄関に、明かりをつけておいたよ。",
    ko: "하늘 문 앞에 불을 켜 뒀어요.",
  },
  {
    en: "Even the moon takes a night off.",
    zh: "月亮也会给自己放一晚假。",
    es: "Hasta la luna se toma una noche libre.",
    ja: "月にだって、お休みの夜があるよ。",
    ko: "달도 하루쯤은 쉬어 가요.",
  },
  {
    en: "No need to write back tonight.",
    zh: "今晚不用急着回信。",
    es: "La respuesta puede esperar a mañana.",
    ja: "今夜はお返事を書かなくていいよ。",
    ko: "오늘 밤은 답장을 쉬어도 괜찮아요.",
  },
  {
    en: "I caught your wish. It’s warm.",
    zh: "接住你的愿望了，还是暖的。",
    es: "Atrapé tu deseo. Sigue calentito.",
    ja: "君の願い、受け取ったよ。あったかいね。",
    ko: "소원을 받았어요. 아직 따뜻하네요.",
  },
  {
    en: "I drew a tiny sun in the margin.",
    zh: "我在信纸边上画了个小太阳。",
    es: "Dibujé un sol diminuto en el margen.",
    ja: "便箋のすみに、小さな太陽を描いたよ。",
    ko: "편지지 한쪽에 작은 해를 그렸어요.",
  },
  {
    en: "With love, from your corner of the universe.",
    zh: "从宇宙里属于你的那个角落，寄来一点爱。",
    es: "Con cariño, desde tu rincón del universo.",
    ja: "君の宇宙の片隅から、愛をこめて。",
    ko: "당신의 우주 한켠에서 사랑을 담아.",
  },
];

const lastNoteKey = "hint_last_guide_note";
let lastNote: number | undefined;

function savedNote() {
  try {
    const index = Number(localStorage.getItem(lastNoteKey) ?? -1);
    if (Number.isInteger(index) && index >= 0 && index < guideNotes.length) return index;
  } catch { /* This visit only. */ }
  return -1;
}

export function nextGuideNote() {
  // Read once. If storage fills up, a stale saved index must not replace the last pick.
  const previous = lastNote ?? savedNote();
  const count = guideNotes.length - (previous < 0 ? 0 : 1);
  const pick = Math.floor(Math.random() * count);
  lastNote = previous >= 0 && pick >= previous ? pick + 1 : pick;
  try { localStorage.setItem(lastNoteKey, String(lastNote)); } catch { /* This visit only. */ }
  return guideNotes[lastNote]!;
}
