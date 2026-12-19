import { afterEach, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../../lib/i18n/translationCatalog";
import { apiFetch } from "../../../lib/api";
import { buildLocalSpreadRecommendation, checkedSpreadRecommendation } from "../../../../../api-server/src/modules/tarot/ai/spreadRecommender";
import { recommendSpread, requestSpreadRecommendation } from "./spreadPicker";

vi.mock("../../../lib/api", () => ({ apiFetch: vi.fn(), apiUrl: (path: string) => path }));
vi.mock("../../../lib/identity", () => ({ getAnonId: () => "fixture" }));

const languages = ["en", "zh", "es", "ja", "ko"] as const;
// Each row gives the expected class and spread independently of both pickers.
const cases = [
  ["feelings", "trueHeart", "Why do I keep thinking about them?", "为什么我一直想到对方？", "¿Por qué sigo pensando en esa persona?", "なぜ相手のことを考え続けてしまうのでしょう？", "왜 자꾸 그 사람이 생각날까요?"],
  ["work", "three", "What should I know before my next job move?", "下一次工作变动前，我需要知道什么？", "¿Qué debo saber antes de mi próximo cambio laboral?", "次の仕事の一歩の前に何を知っておくべきですか？", "다음 커리어 단계 전에 무엇을 알아야 할까요?"],
  ["decision", "three", "Which path is better for me now?", "现在哪一条路更适合我？", "¿Qué camino me conviene más ahora?", "今の私にはどちらの道がよいですか？", "지금 나에게 어느 길이 더 좋을까요?"],
  ["self", "three", "What am I avoiding emotionally?", "我在情绪上逃避什么？", "¿Qué estoy evitando emocionalmente?", "感情の面で何を避けているのでしょう？", "나는 어떤 감정을 피하고 있나요?"],
  ["timing", "three", "Is now the right time to act?", "现在是行动的好时机吗？", "¿Es el momento adecuado para actuar?", "今は行動するのによい時期ですか？", "지금 행동할 때일까요?"],
  ["general", "three", "What is the honest thing I am missing?", "我忽略了哪一个诚实的事实？", "¿Qué verdad me estoy perdiendo?", "見落としている本当のことは何ですか？", "내가 놓치고 있는 진실은 무엇일까요?"],
  ["pastLove", "reconciliation", "Will my ex come back?", "前任会回来吗？", "¿Volverá mi ex?", "元彼と復縁できますか？", "전 애인과 재회할까요?"],
  ["feelings", "trueHeart", "Does she like me?", "他喜欢我吗？", "¿Qué siente por mí?", "彼は私のことが好きですか？", "그 사람이 나를 좋아할까요?"],
  ["couple", "relationship", "How can we improve our relationship?", "我们的关系会怎样发展？", "¿Cómo podemos mejorar nuestra relación?", "二人の関係をどう深めればいい？", "우리 관계는 어떻게 될까요?"],
  ["newLove", "futureLover", "When will I meet someone new?", "什么时候能遇到真爱？", "¿Cuándo conoceré a alguien nuevo?", "いつ新しい恋が始まりますか？", "언제 새로운 사람을 만날까요?"],
  ["attraction", "peachBlossom", "How is my luck in love?", "我的桃花运怎么样？", "¿Cómo está mi suerte en el amor?", "今月の恋愛運は？", "올해 연애운은 어때요?"],
  ["quick", "single", "Should I text him?", "要发消息给他吗？", "¿Debería escribirle?", "連絡していいかな？", "연락할까요?"],
  ["quick", "single", "Give me one quick sign.", "请给我一个提示。", "Dame una sola señal.", "一枚だけ引いてください。", "카드 한 장 뽑아줘."],
  ["money", "three", "How can I save money?", "我的财务状况如何？", "¿Cómo puedo ahorrar dinero?", "お金をどう管理すればいい？", "돈을 어떻게 모을까요?"],
  ["study", "three", "How can I prepare for my next exam?", "下一次考试怎么准备？", "¿Cómo preparo mi examen?", "試験にどう備える？", "시험을 어떻게 준비할까요?"],
  ["plan", "three", "Is my plan on track?", "我的计划进展如何？", "¿Cómo va mi plan?", "この計画は順調？", "내 계획은 잘 진행되고 있나요?"],
  ["decision", "three", "Where should I live?", "我该选择住在哪里？", "¿Dónde debería vivir?", "住む場所をどう選ぶ？", "어디에 살지 어떻게 결정할까요?"],
  ["work", "three", "Sometimes I feel stuck at work", "有时我觉得工作没有进展", "A veces me siento mal en el trabajo", "仕事で行き詰まっています", "직장에서 가끔 막막해요"],
] as const;

for (const [index, language] of languages.entries()) {
  const t = (key: string) => TRANSLATIONS[language][key]!;
  const prompts = ["love", "career", "decision", "self", "timing", "truth"];
  it(`covers all six suggested questions in ${language}`, () => {
    expect(prompts.map(key => t(`tarot.flow.prompt.${key}.question`)))
      .toEqual(cases.slice(0, 6).map(row => row[index + 2]));
  });
  for (const [questionClass, spreadType, ...questions] of cases) {
    const question = questions[index]!;
    it(`${language}: ${question}`, () => {
      const device = recommendSpread(question, t);
      const server = buildLocalSpreadRecommendation(question, language);
      expect(device).toMatchObject({ questionClass, spreadType });
      expect(device.reason.length).toBeGreaterThan(10);
      expect(server).toMatchObject({ questionClass, spreadType, reason: device.reason });
      expect(checkedSpreadRecommendation(question, language, server)).toMatchObject({
        questionClass, spreadType, reason: device.reason, source: "api",
      });
      expect(checkedSpreadRecommendation(question, language, null)).toMatchObject({
        questionClass, spreadType, source: "local",
      });
    });
  }
}

const english = (key: string) => TRANSLATIONS.en[key]!;
it.each([
  ["What about the other option?", "three"],
  ["Is my ex-boss hiring?", "three"],
  ["What does this text mean?", "three"],
  ["Why am I getting mixed signals from the antenna?", "three"],
  ["How does my brother feel about me?", "three"],
  ["这种复合材料适合我的设计吗？", "three"],
  ["¿Cómo está mi suerte amorosa?", "peachBlossom"],
  ["Was that the right time to talk to her?", "three"],
  ["How can I help her with the interview?", "three"],
  ["Will my business partner and I agree?", "three"],
  ["Why is my manager sending mixed signals at work?", "three"],
  ["Will we get back together after no contact?", "reconciliation"],
  ["Why is he sending mixed signals?", "trueHeart"],
  ["Does Alex like me?", "trueHeart"],
  ["Is it worth it?", "single"],
  ["Should I go? Should I stay?", "three"],
  ["¿Dónde está el próximo examen?", "three"],
])("handles %s without fragment matches", (question, spreadType) => {
  expect(recommendSpread(question, english).spreadType).toBe(spreadType);
  expect(buildLocalSpreadRecommendation(question).spreadType).toBe(spreadType);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

const timing = "Is now the right time to act?";
const local = recommendSpread(timing, english);
it("keeps the local pick with an old server, then accepts a classified response", async () => {
  const signal = new AbortController().signal;
  const legacy = { spreadType: "peachBlossom", reason: "Timing", focusLabel: "Timing", source: "api", confidence: "high" };
  vi.mocked(apiFetch).mockResolvedValueOnce(Response.json(legacy))
    .mockResolvedValueOnce(Response.json({ ...local, source: "api" }));
  expect(await requestSpreadRecommendation(timing, signal, "en", local)).toEqual(local);
  expect(await requestSpreadRecommendation(timing, signal, "en", local)).toEqual({ ...local, source: "api" });
});

it("cancels a slow service request so the existing local fallback can finish", async () => {
  vi.useFakeTimers();
  vi.mocked(apiFetch).mockImplementationOnce((_, init) => new Promise((_, reject) => {
    init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
  }));
  const result = requestSpreadRecommendation(timing, new AbortController().signal, "en", local);
  const assertion = expect(result).rejects.toMatchObject({ name: "AbortError" });
  await vi.advanceTimersByTimeAsync(4500);
  await assertion;
});

it("accepts a non-romantic correction but never promotes a work question to romance", async () => {
  const signal = new AbortController().signal;
  const work = recommendSpread("What about my next job?", english);
  const ambiguous = recommendSpread("Why am I getting mixed signals?", english);
  vi.mocked(apiFetch).mockResolvedValueOnce(Response.json({ ...work, source: "api" }))
    .mockResolvedValueOnce(Response.json({ ...ambiguous, source: "api" }));
  expect(await requestSpreadRecommendation("Why am I getting mixed signals?", signal, "en", ambiguous))
    .toMatchObject({ questionClass: "work", spreadType: "three", reason: work.reason });
  expect(await requestSpreadRecommendation("What about my next job?", signal, "en", work)).toEqual(work);
});
