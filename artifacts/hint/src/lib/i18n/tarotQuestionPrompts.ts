import type { HintLanguage } from "./index";

// A saved question can come from any language, even when only one mobile pack is loaded.
export const TAROT_QUESTION_PROMPTS: Record<HintLanguage, Record<string, string>> = {
  en: {
    "tarot.flow.prompt.love.question": "Why do I keep thinking about them?",
    "tarot.flow.prompt.career.question": "What should I know before my next job move?",
    "tarot.flow.prompt.decision.question": "Which path is better for me now?",
    "tarot.flow.prompt.self.question": "What am I avoiding emotionally?",
    "tarot.flow.prompt.timing.question": "Is now the right time to act?",
    "tarot.flow.prompt.truth.question": "What is the honest thing I am missing?",
  },
  zh: {
    "tarot.flow.prompt.love.question": "为什么我一直想到对方？",
    "tarot.flow.prompt.career.question": "下一次工作变动前，我需要知道什么？",
    "tarot.flow.prompt.decision.question": "现在哪一条路更适合我？",
    "tarot.flow.prompt.self.question": "我在情绪上逃避什么？",
    "tarot.flow.prompt.timing.question": "现在是行动的好时机吗？",
    "tarot.flow.prompt.truth.question": "我忽略了哪一个诚实的事实？",
  },
  es: {
    "tarot.flow.prompt.love.question": "¿Por qué sigo pensando en esa persona?",
    "tarot.flow.prompt.career.question": "¿Qué debo saber antes de mi próximo cambio laboral?",
    "tarot.flow.prompt.decision.question": "¿Qué camino me conviene más ahora?",
    "tarot.flow.prompt.self.question": "¿Qué estoy evitando emocionalmente?",
    "tarot.flow.prompt.timing.question": "¿Es el momento adecuado para actuar?",
    "tarot.flow.prompt.truth.question": "¿Qué verdad me estoy perdiendo?",
  },
  ja: {
    "tarot.flow.prompt.love.question": "なぜ相手のことを考え続けてしまうのでしょう？",
    "tarot.flow.prompt.career.question": "次の仕事の一歩の前に何を知っておくべきですか？",
    "tarot.flow.prompt.decision.question": "今の私にはどちらの道がよいですか？",
    "tarot.flow.prompt.self.question": "感情の面で何を避けているのでしょう？",
    "tarot.flow.prompt.timing.question": "今は行動するのによい時期ですか？",
    "tarot.flow.prompt.truth.question": "見落としている本当のことは何ですか？",
  },
  ko: {
    "tarot.flow.prompt.love.question": "왜 자꾸 그 사람이 생각날까요?",
    "tarot.flow.prompt.career.question": "다음 커리어 단계 전에 무엇을 알아야 할까요?",
    "tarot.flow.prompt.decision.question": "지금 나에게 어느 길이 더 좋을까요?",
    "tarot.flow.prompt.self.question": "나는 어떤 감정을 피하고 있나요?",
    "tarot.flow.prompt.timing.question": "지금 행동할 때일까요?",
    "tarot.flow.prompt.truth.question": "내가 놓치고 있는 진실은 무엇일까요?",
  },
};
