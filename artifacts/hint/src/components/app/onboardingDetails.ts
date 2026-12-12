import type { HintLanguage } from "../../lib/i18n";

type Details = {
  beta: string;
  waking: string;
  skip: string;
  title: string;
  storage: string;
  nameLimit: string;
  cityLimit: string;
  chooseDay: string;
  enterYear: string;
};

export const onboardingDetails: Record<HintLanguage, Details> = {
  en: {
    skip: "Skip intro",
    waking: "Hint may be waking up. Have your tester code handy.",
    beta: "Private beta · Readings need a tester code.",
    title: "Your name and birthday",
    storage: "Saved on this device. Your profile syncs with Hint once you connect and give permission.",
    nameLimit: "Use 120 characters or fewer for your name.",
    cityLimit: "Use 200 characters or fewer for your birth city.",
    enterYear: "Enter a four-digit year from 1900 onward.",
    chooseDay: "Choose a day in this month.",
  },
  zh: {
    skip: "跳过介绍",
    waking: "Hint 可能正在启动。请准备好测试邀请码。",
    beta: "内测期间，解读需要测试邀请码。",
    title: "你的称呼和生日",
    storage: "资料保存在本机。连接并同意后，资料才会同步到 Hint。",
    nameLimit: "称呼最多可输入 120 个字符。",
    cityLimit: "出生城市最多可输入 200 个字符。",
    enterYear: "请输入 1900 年或以后的四位数年份。",
    chooseDay: "请重新选择这个月的日期。",
  },
  es: {
    skip: "Saltar introducción",
    waking: "Puede que Hint esté arrancando. Ten tu código a mano.",
    beta: "Beta privada · Necesitas un código para las lecturas.",
    title: "Tu nombre y fecha de nacimiento",
    storage: "Tu perfil se guarda en este dispositivo. Se sincroniza con Hint cuando te conectas y das permiso.",
    nameLimit: "Usa un máximo de 120 caracteres para tu nombre.",
    cityLimit: "Usa un máximo de 200 caracteres para tu ciudad de nacimiento.",
    enterYear: "Escribe un año de cuatro cifras a partir de 1900.",
    chooseDay: "Elige un día de este mes.",
  },
  ja: {
    skip: "紹介をスキップ",
    waking: "Hint は起動中かもしれません。招待コードをご用意ください。",
    beta: "限定ベータ版 · リーディングには招待コードが必要です。",
    title: "お名前と生年月日",
    storage: "プロフィールはこの端末に保存されます。接続して同意すると、Hint と同期されます。",
    nameLimit: "お名前は120文字以内で入力してください。",
    cityLimit: "出生地は200文字以内で入力してください。",
    enterYear: "1900年以降の西暦を4桁で入力してください。",
    chooseDay: "この月にある日付を選び直してください。",
  },
  ko: {
    skip: "소개 건너뛰기",
    waking: "Hint가 깨어나는 중일 수 있어요. 테스터 코드를 준비해 주세요.",
    beta: "비공개 베타 · 리딩에는 테스터 코드가 필요해요.",
    title: "이름과 생년월일",
    storage: "프로필은 이 기기에 저장돼요. 연결하고 동의하면 Hint와 동기화돼요.",
    nameLimit: "이름은 120자 이내로 입력해 주세요.",
    cityLimit: "출생 도시는 200자 이내로 입력해 주세요.",
    enterYear: "1900년 이후의 연도를 네 자리로 입력하세요.",
    chooseDay: "해당 월에 맞는 날짜를 다시 선택해 주세요.",
  },
};
