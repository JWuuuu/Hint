import { apiFetch, apiUrl } from "../../../lib/api";
import { getAnonId } from "../../../lib/identity";
import type { SpreadRecommendation, SpreadRecommendationQuestionClass } from "@workspace/api-client-react";
import type { HintLanguage } from "../../../lib/i18n";

export const spreadForClass = {
  pastLove: "reconciliation",
  feelings: "trueHeart",
  couple: "relationship",
  newLove: "futureLover",
  attraction: "peachBlossom",
  work: "three",
  money: "three",
  study: "three",
  decision: "three",
  timing: "three",
  self: "three",
  plan: "three",
  general: "three",
  quick: "single",
} as const satisfies Record<SpreadRecommendationQuestionClass, string>;

type QuestionClass = keyof typeof spreadForClass;

// Latin expressions see entire words, including accented letters. CJK phrases
// can sit next to particles and do not require whitespace.
function words(pattern: RegExp) {
  return new RegExp("(?:^| )(?:" + pattern.source + ")(?= |$)", "u");
}

const quick = words(/one (?:quick |clear )?(?:sign|card)|a (?:quick|single) (?:sign|card)|just a sign|yes or no|una (?:sola |única )?(?:señal|carta)|sí o no|si o no/);
const work = words(/jobs?|career|at work|my work|work on my career|workplace|business|office|coworker|boss|interview|company|hiring|promotion|salary|job offer|trabajo|laboral|empleo|negocio|jefe|empresa|entrevista|carrera profesional/);
const money = words(/money|finances?|financial|debt|savings?|invest(?:ment)?|budget|rent|dinero|finanzas|deudas?|ahorros?|invertir|presupuesto/);
const study = words(/exams?|stud(?:y|ies|ying)|school|grades?|college|university|examen|exámenes|estudiar|estudios|escuela|universidad/);
const plan = words(/plan|project|strategy|scheme|proyecto|estrategia/);
const timing = words(/when|timing|right time|good time|too soon|too late|how long|should i wait|cuándo|cuando|momento|esperar|demasiado pronto/);
const self = words(/myself|emotionally|my emotions|my fears|feel stuck|avoiding|self love|self esteem|emocionalmente|evitando|mis emociones|mí mismo|mí misma|amor propio/);
const decision = words(/which|choose|choice|decide|decision|options?|where should|where to|move to|elegir|decisión|decidir|camino|opciones|dónde|donde/);
const pastLove = words(/(?:my|an|our|his|her|their) ex(?! (?:boss|colleague|coworker|employer|manager|teacher))|ex (?:boyfriend|girlfriend|husband|wife|partner)|breakup|our break up|we break up|we broke up|i broke up with|did i break up with|after (?:the |a )?break up|after breaking up|our split|no contact|back together|reconcile with (?:him|her|them|my partner)|will we reconcile|mi ex(?! (?:jefe|jefa|colega|empresa))|expareja|ruptura|contacto cero|volveremos a estar juntos|volver con mi pareja|reconciliarnos/);
const feelings = words(/mixed signals?|how (?:does (?:he|she|my crush)|do they) (?:really )?feel$|(?:he|she|they) (?:really )?think (?:of|about) me|(?:he|she|they|my crush|my partner|does [\p{L}]+) (?:really |still )?(?:likes?|loves?|miss(?:es)?|wants?) me|(?:his|her|their) (?:true |real )?feelings|feelings for me|feel(?:s)? (?:about|for) me|in love with me|romantically interested in me|(?:he|she|they|my crush) (?:interested in|into) me|keep thinking about (?:them|him|her|my crush)|qu[eé] siente (?:por m[ií]|[ée]l por m[ií]|ella por m[ií])|siente algo por mí|le gusto|me quiere|me ama|me extraña|me echa de menos|quiere estar conmigo|sus sentimientos|señales (?:mixtas|confusas|contradictorias|ambiguas)|sigo pensando en esa persona/u);
const couple = words(/our relationship|my romantic relationship|my relationship with my (?:partner|girlfriend|boyfriend|husband|wife)|our marriage|our romantic connection|as a couple|where do we stand|where is my relationship (?:going|headed)|our future together|between us romantically|are we compatible|are we meant to be|my partner and i|my (?:boyfriend|girlfriend|wife|husband) and i|nuestra relaci[oó]n|mi relaci[oó]n de pareja|nuestra pareja|como pareja|mi pareja y yo|nuestro matrimonio|somos compatibles|nuestra vida juntos/);
const newLove = words(/future (?:lover|partner|spouse)|new love|find (?:true )?love|meet (?:someone (?:new|special)|someone$|somebody new|my soulmate|my next partner|the one)|find (?:a partner|my soulmate|the one)|next relationship|love (?:arrive|come|find me)|mi futura pareja|nuevo amor|conocer(?:é)? a alguien|encontrar(?:é)? (?:el )?amor|llegará el amor|próxima relación/);
const attraction = words(/romantic (?:luck|attraction|appeal|prospects)|(?:luck|chances) (?:in|with) love|my romantic future|love (?:life|luck)|dating (?:life|luck|prospects)|attract (?:love|a partner)|attractive am i|suerte (?:en el amor|amorosa)|vida amorosa|atracción romántica|atractivo romántico|atraer el amor/);
const nonRomantic = words(/friendship|friends?|family|parents?|siblings?|mother|father|sister|brother|manager|pets?|dogs?|cats?|therapist|doctor|professor|teachers?|customers?|team|market|traffic|antenna|radio|wifi|computer|network|physics|gravity|colleagues?|clients?|teammates?|professional|business partner|amigos?|amistad|familia|profesional|socios?/);

const workingRelationship = words(/(?:business|work|working|professional|client|customer|commercial|project|office|workplace|corporate|investment|financial|trading|sales) (?:partner|relationship)|(?:partner|relationship) at work|relationship with (?:my |a |our )?(?:boss|coworker|employer|client|colleague)|relaci[oó]n (?:laboral|profesional|comercial|con un cliente)|soci[oa] de negocios/);
const otherPartner = words(/(?:study|lab|class|dance|running|training|tennis|research|travel|practice|accountability|sparring) partner|relationship between(?! (?:us|me and my|my (?:partner|girlfriend|boyfriend|husband|wife)))|relationship (?:to|with) (?:money|food|work|alcohol|myself)|crush (?:my|the|this|it)/);
const relationship = words(/relationship|partner|marriage|boyfriend|girlfriend|husband|wife|spouse|crush|esta relaci[oó]n|mi relaci[oó]n|matrimonio|mi (?:pareja|novi[oa]|espos[oa]|marido)/);
const crush = words(/(?:my|a|mi) crush|(?:la )?persona que me gusta|(?:el chico|la chica) que me gusta/);
const consideringBreakup = words(/(?:should|could|do) (?:i|we) (?:break up(?: with (?:him|her|them|my partner))?|end this relationship)|(?:debería|debo) (?:terminar|romper|cortar) con (?:él|ella|mi pareja)/);

function questionText(question: string) {
  return question.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

function hasNonRomanticCue(text: string) {
  return nonRomantic.test(text) || otherPartner.test(text) ||
    /朋友关系|友谊|家人|同事|前任领导|前任主管|复合材料|复合词|复合物|复合函数|复合肥|合作伙伴|友達|友情|家族|同僚|친구 사이|우정|가족|동료/.test(text);
}

// A protected question and an unknown question can both show Three Card.
// Only the unknown one can take a different classification from the model.
function canRefine(question: string, localClass: QuestionClass) {
  return localClass === "general" && !hasNonRomanticCue(questionText(question));
}

function mentionsRelationship(text: string) {
  return relationship.test(text) || crush.test(text) ||
    /这段感情|这段关系|我们的关系|婚姻|伴侣|男朋友|女朋友|男友|女友|丈夫|妻子|老公|老婆|暗恋的人|喜欢的人|この関係|二人の関係|結婚生活|夫婦|彼氏|彼女が浮気|彼女は浮気|恋人|パートナー|好きな人|이 관계|우리 관계|결혼 생활|남자친구|여자친구|남편|아내|짝사랑|좋아하는 사람/.test(text);
}

function practicalTopic(text: string) {
  if (work.test(text) || /工作|事业|面试|公司|职场|老板|求职|转职|仕事|転職|就職|職場|面接|上司|직장|직업|커리어|이직|면접|취업|회사/.test(text)) return "work";
  if (money.test(text) || /金钱|财务|投资|存款|收入|理财|お金|貯金|投資|家計|돈을|재정|투자|저축|수입/.test(text)) return "money";
  if (study.test(text) || /考试|学习|学业|学校|大学|試験|勉強|受験|시험|공부|학교|대학/.test(text)) return "study";
  if (plan.test(text) || /计划|项目|方案|計画|プロジェクト|계획|프로젝트/.test(text)) return "plan";
  return undefined;
}

function isShortQuestion(text: string) {
  if (/^(?:should|can|could|will|would|do|did|am|is|are|has|have) (?:i|we|it|this|that|he|she|they) [\p{L}]+(?: [\p{L}]+)?$/u.test(text)) return true;
  if (/^(?:debo|debería|puedo|podría|vale la pena|funcionará|voy a)(?: [\p{L}]+){0,2}$/u.test(text)) return true;
  return text.length <= 10 && /(?:吗|好吗|可以吗|行不行|べき|いいですか|いいかな|ますか|할까요|될까요|될까|해도 돼|할까)$/.test(text);
}

export function classifyQuestion(question: string): QuestionClass {
  const text = questionText(question);
  if (quick.test(text) || /一个信号|一个提示|一张牌|是或否|一枚だけ|一枚引|ひとつのサイン|一つのサイン|はいかいいえ|한 장|신호 하나|예 아니오/.test(text)) return "quick";

  if (workingRelationship.test(text) || /工作关系|生意伙伴|客户关系|ビジネスパートナー|仕事上の関係|取引先|사업 파트너|업무 관계|고객 관계/.test(text)) return "work";
  const topic = practicalTopic(text);
  if (hasNonRomanticCue(text)) return topic ?? "general";

  // Saving a relationship or investing time in a partner is about the pair.
  const personal = mentionsRelationship(text);
  if (topic && !personal) return topic;
  if (consideringBreakup.test(text) || /(?:该|要不要|应该).{0,8}分手|分手好吗|分手吗|別れるべき|別れたほうがいい|別れた方がいい|헤어져야|헤어질까/.test(text)) return "couple";
  if (pastLove.test(text) || /前任|前男友|前女友|复合|分手|断联|元彼|元カノ|元恋人|復縁|別れた|音信不通|전 연인|전 애인|전 남친|전 여친|전남친|전여친|재회|헤어진|이별|연락이 끊/.test(text)) return "pastLove";
  if (crush.test(text) || /暗恋的人|喜欢的人|会不会想我|会想我吗|想念我|是否爱我|想和我在一起|私に会いたい|私が恋しい|私を愛して|私と付き合いたい|好きな人|나를 그리워|날 그리워|나와 사귀고|짝사랑|좋아하는 사람/.test(text)) return "feelings";
  if (feelings.test(text) || /喜欢我|爱我吗|对我是什么感觉|对我什么感觉|对我有意思|对我的感情|对我有感觉|对我有好感|对方的心意|对方的真实想法|暧昧不清|忽冷忽热|一直想到对方|私のことが好き|私を好き|私のことをどう思|私に気がある|相手の気持ち|彼の気持ち|彼女の気持ち|私をどう思|彼の本音|彼女の本音|思わせぶり|相手のことを考え続け|나를 좋아|날 좋아|저를 좋아|나를 사랑|상대의 속마음|그 사람의 마음|그의 마음|그녀의 마음|나를 어떻게 생각|밀당|헷갈리게|그 사람이 생각날/.test(text)) return "feelings";
  if (newLove.test(text) || /新恋情|新的爱情|遇到新的人|遇到合适的人|遇到另一半|遇见另一半|遇到正缘|遇见新的人|遇到真爱|遇见真爱|未来的?伴侣|未来的?恋人|未来的?另一半|下一段感情|爱情什么时候|脱单|新しい恋|新しい出会い|恋人ができ|未来の恋人|運命の人|素敵な人に出会|새로운 사랑|새 사랑|새로운 사람|새 연인|새로운 인연|미래의 연인|연인을 만|인연을 만/.test(text)) return "newLove";
  if (personal || couple.test(text) || /我们的关系|我们之间的关系|我和伴侣|我和男朋友|我和女朋友|我们俩的感情|我们的感情|我们合适吗|我们的婚姻|情侣关系|私たちの関係|二人の関係|ふたりの関係|二人の相性|二人の未来|夫婦関係|우리 관계|우리의 관계|우리 둘의|우리 사이|부부 관계|우리의 궁합/.test(text)) return "couple";
  if (attraction.test(text) || /桃花运|我的桃花|桃花旺|招桃花|恋爱运|感情运|爱情运|异性缘|恋愛運|モテ運|恋の運勢|恋愛の魅力|연애운|애정운|이성에게 매력|연애 매력/.test(text)) return "attraction";
  if (timing.test(text) || /什么时候|好时机|合适的时间|时机|何時ごろ|いつ頃|いつが|いつにな|タイミング|よい時期|언제|타이밍|행동할 때|좋은 시기/.test(text)) return "timing";
  if (self.test(text) || /情绪|逃避|内心|自我|感情の面|自分自身|避けて|감정|피하고|나 자신/.test(text)) return "self";
  if (decision.test(text) || /选择|决定|哪一?条路|どちら|選択|選ぶ|어느 길|선택|결정/.test(text)) return "decision";
  if (isShortQuestion(text) && !/[?？].+\S/u.test(question.trim())) return "quick";
  return "general";
}

export function spreadReasonKey(
  question: string,
  spreadType: string,
  recommendation?: { spreadType: string; questionClass?: QuestionClass } | null,
) {
  const focus = (recommendation?.spreadType === spreadType && recommendation.questionClass)
    || classifyQuestion(question);
  const key = spreadType === "three" && spreadForClass[focus] === "three" && focus !== "general"
    ? focus
    : spreadType;
  return "tarot.spreadRecommendation.reason." + key;
}

const labels = {
  pastLove: "Reconnection", feelings: "Feelings", couple: "Your relationship",
  newLove: "New love", attraction: "Attraction", work: "Work", money: "Money",
  study: "Studies", decision: "Your choice", timing: "Timing", self: "Your feelings",
  plan: "Your plan", general: "The bigger picture", quick: "One sign",
};

export function recommendSpread(question: string, t: (key: string) => string) {
  const questionClass = classifyQuestion(question);
  const spreadType = spreadForClass[questionClass];
  return {
    questionClass,
    spreadType,
    reason: t(spreadReasonKey(question, spreadType, { questionClass, spreadType })),
    focusLabel: labels[questionClass],
    confidence: questionClass === "general" ? "low" as const : "medium" as const,
    source: "local" as const,
  };
}

// Older servers can suggest a romance spread for timing. Keep the local
// explanation if the response is unclassified or contradicts the question.
export async function requestSpreadRecommendation(
  question: string,
  signal: AbortSignal,
  language: HintLanguage,
  local: ReturnType<typeof recommendSpread>,
) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 4500);
  try {
    const response = await apiFetch(apiUrl("/api/tarot/spread-recommendation"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ question, language, anonId: getAnonId() }),
    });
    if (!response.ok) return { ...local };
    const data: Partial<SpreadRecommendation> = await response.json();
    if (!data?.questionClass || typeof data.reason !== "string" || !data.reason.trim() ||
        typeof data.focusLabel !== "string" || !data.focusLabel.trim()) return { ...local };
    const spreadType = spreadForClass[data.questionClass];
    if (!spreadType || data.spreadType !== spreadType) return { ...local };

    const refinement = data.source === "api" && canRefine(question, local.questionClass);
    const nonRomanticCorrection = spreadType === "three" && !["three", "single"].includes(local.spreadType);
    if (!refinement && !nonRomanticCorrection &&
        (data.questionClass !== local.questionClass || data.source !== "api")) return { ...local };

    const changed = data.questionClass !== local.questionClass;
    return {
      questionClass: data.questionClass,
      spreadType,
      focusLabel: changed ? data.focusLabel : local.focusLabel,
      reason: changed ? data.reason : local.reason,
      source: data.source === "api" ? "api" as const : "local" as const,
      confidence: data.confidence === "high" || data.confidence === "low" ? data.confidence : "medium" as const,
    };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
