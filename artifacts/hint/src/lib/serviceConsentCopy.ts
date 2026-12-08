import type { HintLanguage } from "./i18n";

/** The words for asking, showing and withdrawing permission to share with the reading and chart services. */
const rows = [
  ["title", "Before Hint reads for you", "在 Hint 为你解读之前", "Antes de que Hint lea para ti", "リーディングの前に", "Hint가 리딩을 시작하기 전에"],
  ["body", "Hint writes your readings with OpenAI’s models and calculates your chart with AstrologyAPI. To do that, it sends them:", "Hint 使用 OpenAI 的模型撰写解读，并通过 AstrologyAPI 计算星盘。为此，Hint 会向它们发送：", "Hint escribe tus lecturas con los modelos de OpenAI y calcula tu carta con AstrologyAPI. Para hacerlo, les envía:", "Hintは、OpenAIのモデルでリーディングを作成し、AstrologyAPIで出生図を計算します。そのために、次の情報を送信します。", "Hint는 OpenAI의 모델로 리딩을 작성하고 AstrologyAPI로 차트를 계산합니다. 이를 위해 다음 정보를 보냅니다."],
  ["item1", "What you type or say, and the cards you draw", "你输入或说出的内容，以及你抽到的牌", "Lo que escribes o dices, y las cartas que sacas", "入力した内容や話した内容、引いたカード", "입력하거나 말한 내용, 그리고 뽑은 카드"],
  ["item2", "Your name and birth details, when a reading or chart needs them", "解读或星盘需要时，你的称呼与出生资料", "Tu nombre y tus datos de nacimiento, cuando una lectura o una carta los necesita", "リーディングや出生図に必要な場合の、お名前と出生情報", "리딩이나 차트에 필요한 경우, 이름과 출생 정보"],
  ["note", "This device sends nothing to these services until you agree. You can withdraw this at any time in Settings.", "在你同意之前，此设备不会向这些服务发送任何内容。你可以随时在设置中撤回同意。", "Este dispositivo no envía nada a estos servicios hasta que aceptes. Puedes retirar el permiso cuando quieras en Ajustes.", "同意するまで、この端末からこれらのサービスには何も送信されません。同意は設定からいつでも取り消せます。", "동의하기 전에는 이 기기에서 이 서비스들로 아무것도 전송되지 않습니다. 설정에서 언제든지 동의를 철회할 수 있습니다."],
  ["agree", "Agree and continue", "同意并继续", "Aceptar y continuar", "同意して続ける", "동의하고 계속하기"],
  ["notNow", "Not now", "暂不同意", "Ahora no", "今はしない", "나중에 하기"],
  ["notNowDetail", "Opens your Profile. Readings and charts stay closed until you agree.", "将打开个人资料。在你同意之前，解读与星盘暂不开放。", "Abre tu Perfil. Las lecturas y las cartas siguen cerradas hasta que aceptes.", "プロフィールを開きます。同意するまで、リーディングと出生図は利用できません。", "프로필이 열립니다. 동의하기 전까지 리딩과 차트는 이용할 수 없습니다."],
  ["label", "AI and chart services", "AI 与星盘服务", "Servicios de IA y carta astral", "AIと出生図のサービス", "AI 및 차트 서비스"],
  ["allowed", "Allowed", "已允许", "Permitido", "許可済み", "허용됨"],
  ["notAllowed", "Not allowed", "未允许", "No permitido", "未許可", "허용 안 함"],
  ["intro", "What Hint shares to write a reading or calculate a chart, and your choice about it.", "Hint 为撰写解读或计算星盘会分享哪些内容，以及你的选择。", "Qué comparte Hint para escribir una lectura o calcular una carta, y tu decisión al respecto.", "リーディングの作成や出生図の計算のためにHintが共有する内容と、あなたの選択。", "리딩 작성과 차트 계산을 위해 Hint가 공유하는 내용과 그에 대한 선택."],
  ["openai", "Writes readings, answers and voice transcripts from what you type or say, the cards drawn and the profile details a reading needs.", "根据你输入或说出的内容、抽到的牌以及解读所需的资料，撰写解读、回答与语音转写。", "Escribe lecturas, respuestas y transcripciones de voz a partir de lo que escribes o dices, las cartas que salen y los datos del perfil que necesita una lectura.", "入力または話した内容、引いたカード、リーディングに必要なプロフィール情報をもとに、リーディング、回答、音声の文字起こしを作成します。", "입력하거나 말한 내용, 뽑은 카드, 리딩에 필요한 프로필 정보를 바탕으로 리딩, 답변, 음성 받아쓰기를 작성합니다."],
  ["astrology", "Calculates charts from the birth date, time and place you enter.", "根据你填写的出生日期、时间与地点计算星盘。", "Calcula cartas a partir de la fecha, la hora y el lugar de nacimiento que introduces.", "入力された生年月日、出生時刻、出生地から出生図を計算します。", "입력한 생년월일, 출생 시간, 출생 장소로 차트를 계산합니다."],
  ["since", "Allowed on {date}", "已于 {date} 允许", "Permitido el {date}", "{date}に許可", "{date}에 허용함"],
  ["offNote", "Hint will ask again before your next reading or chart.", "下次解读或计算星盘前，Hint 会再次询问。", "Hint volverá a preguntar antes de tu próxima lectura o carta.", "次のリーディングや出生図の前に、Hintがもう一度確認します。", "다음 리딩이나 차트 전에 Hint가 다시 확인합니다."],
  ["withdraw", "Withdraw permission", "撤回同意", "Retirar el permiso", "同意を取り消す", "동의 철회"],
  ["withdrawConfirm", "Stop sharing with these services? Hint will ask again before your next reading or chart. Your saved history stays until you clear it. A Together invitation you already sent can still be answered until it expires 7 days after you sent it, or until you clear your history; if it is answered, your birth details are used to calculate the shared chart.", "要停止与这些服务分享吗？下次解读或计算星盘前，Hint 会再次询问。已保存的历史会保留，直到你清除。你已发出的合盘邀请，在发出 7 天后到期之前或在你清除历史之前，仍可能被对方回应；若被回应，会使用你的出生资料计算合盘。", "¿Dejar de compartir con estos servicios? Hint volverá a preguntar antes de tu próxima lectura o carta. Tu historial guardado se conserva hasta que lo borres. Una invitación de Juntos que ya enviaste aún puede responderse hasta que caduque, 7 días después de enviarla, o hasta que borres tu historial; si se responde, se usan tus datos de nacimiento para calcular la carta compartida.", "これらのサービスとの共有を停止しますか？次のリーディングや出生図の前に、Hintがもう一度確認します。保存した履歴は消去するまで残ります。すでに送った「ふたり」の招待は、送信から7日後に期限が切れるまで、または履歴を消去するまで回答される場合があります。回答された場合は、あなたの出生情報を使って二人のチャートを計算します。", "이 서비스들과의 공유를 중단할까요? 다음 리딩이나 차트 전에 Hint가 다시 확인합니다. 저장된 기록은 삭제하기 전까지 유지됩니다. 이미 보낸 함께 초대는 보낸 지 7일 뒤 만료되거나 기록을 삭제할 때까지 응답될 수 있으며, 응답되면 출생 정보로 두 사람의 차트를 계산합니다."],
  ["keep", "Keep allowed", "保持允许", "Mantener permitido", "許可したままにする", "허용 유지"],
  ["allow", "Allow", "允许", "Permitir", "許可する", "허용"],
  ["keepHistory", "Keep everything", "全部保留", "Conservar todo", "すべて残す", "모두 유지"],
] as const;

export type ServiceConsentCopyKey = typeof rows[number][0];
const languages: HintLanguage[] = ["en", "zh", "es", "ja", "ko"];
export const SERVICE_CONSENT_COPY = Object.fromEntries(languages.map((language, index) => [
  language, Object.fromEntries(rows.map(row => [row[0], row[index + 1]])),
])) as Record<HintLanguage, Record<ServiceConsentCopyKey, string>>;
