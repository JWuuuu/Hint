import { Link } from "wouter";
import { hintStoreUrl } from "@/lib/publicUrls";
import { useLanguage, type HintLanguage } from "@/lib/i18n";
import hintAtRest from "../../../mascot-library/versions/v3.2/assets/empty-rest.png";

/**
 * The page a shared receipt's link leads to. People who have Hint never see
 * it: on their iPhone the same address opens the app (see
 * public/.well-known/apple-app-site-association).
 */
type Copy = { title: string; body: string; get: string; testing: string; privacy: string; terms: string };

export const DOWNLOAD_COPY: Record<HintLanguage, Copy> = {
  en: {
    title: "A letter from the universe, every day.",
    body: "Hint is a daily tarot and astrology companion for iPhone.",
    get: "Get Hint for iPhone",
    testing: "Hint is in private testing right now. Testers are invited by email, and it opens to everyone soon.",
    privacy: "Privacy", terms: "Terms",
  },
  zh: {
    title: "每天一封来自宇宙的信。",
    body: "Hint 是一款 iPhone 上的每日塔罗与星盘陪伴应用。",
    get: "获取 iPhone 版 Hint",
    testing: "Hint 目前处于内部测试阶段。测试者通过邮件受邀，很快向所有人开放。",
    privacy: "隐私", terms: "条款",
  },
  es: {
    title: "Una carta del universo, cada día.",
    body: "Hint es una app de tarot y astrología diarios para iPhone.",
    get: "Obtener Hint para iPhone",
    testing: "Hint está ahora en pruebas privadas. Los testers reciben la invitación por correo, y pronto se abrirá a todo el mundo.",
    privacy: "Privacidad", terms: "Términos",
  },
  ja: {
    title: "毎日届く、宇宙からの手紙。",
    body: "Hint は iPhone 向けの毎日のタロットと星占いのアプリです。",
    get: "iPhone 版 Hint を入手",
    testing: "Hint は現在、非公開テスト中です。テスターにはメールで招待が届き、まもなく皆さまに公開されます。",
    privacy: "プライバシー", terms: "利用規約",
  },
  ko: {
    title: "매일 도착하는 우주의 편지.",
    body: "Hint는 iPhone용 데일리 타로·점성술 앱입니다.",
    get: "iPhone용 Hint 받기",
    testing: "Hint는 지금 비공개 테스트 중입니다. 테스터는 이메일로 초대되며, 곧 모두에게 열립니다.",
    privacy: "개인정보", terms: "약관",
  },
};

export function DownloadLanding() {
  const { language } = useLanguage();
  const copy = DOWNLOAD_COPY[language];
  const store = hintStoreUrl();
  return <main className="hint-app-scroll flex h-full flex-col items-center justify-center overflow-y-auto px-7 pb-[calc(2.5rem+var(--hint-safe-bottom,0px))] pt-[calc(2.5rem+var(--hint-safe-top,0px))] text-center" style={{ color: "var(--hint-text)" }} data-testid="download-landing">
    <img src={hintAtRest} alt="" width={132} height={132} className="size-[132px] select-none" draggable={false} />
    <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--hint-muted)" }}>Hint</p>
    <h1 className="mt-3 max-w-[18ch] font-serif text-[32px] leading-[1.15]" style={{ textWrap: "balance" }}>{copy.title}</h1>
    <p className="mt-4 max-w-[34ch] text-[16px] leading-relaxed" style={{ textWrap: "pretty" }}>{copy.body}</p>
    {store
      ? <a href={store} referrerPolicy="no-referrer" className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 text-[15px] font-semibold" style={{ background: "var(--hint-text)", color: "var(--hint-page-bg, #fbf6f3)" }}>{copy.get}</a>
      : <p className="mt-6 max-w-[34ch] text-[14px] leading-relaxed" style={{ color: "var(--hint-muted)", textWrap: "pretty" }}>{copy.testing}</p>}
    <nav className="mt-10 flex items-center gap-2 text-[13px]" style={{ color: "var(--hint-muted)" }}>
      <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center justify-center px-3 underline underline-offset-4">{copy.privacy}</Link>
      <Link href="/terms" className="inline-flex min-h-11 min-w-11 items-center justify-center px-3 underline underline-offset-4">{copy.terms}</Link>
    </nav>
  </main>;
}
