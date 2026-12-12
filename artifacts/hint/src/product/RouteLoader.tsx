import { Component, Suspense, useEffect, useState, type ReactNode } from "react";
import { failureScreen, recordFailure, ReportScreen } from "../lib/mobile/failureReport";
import { Link } from "wouter";
import { useLanguage } from "../lib/i18n";

const COPY = {
  en: ["Opening the room…", "This room could not be loaded.", "Check your connection, then reload this page to try again.", "Reload room"],
  zh: ["正在打开房间…", "无法加载此房间。", "检查连接后重新加载此页以重试。", "重新加载房间"],
  es: ["Abriendo el espacio…", "No se pudo cargar este espacio.", "Comprueba la conexión y vuelve a cargar esta página.", "Volver a cargar"],
  ja: ["ルームを開いています…", "このルームを読み込めませんでした。", "接続を確認して、このページを再読み込みしてください。", "再読み込み"],
  ko: ["공간을 여는 중…", "이 공간을 불러오지 못했습니다.", "연결을 확인한 후 이 페이지를 다시 불러오세요.", "다시 불러오기"],
};
const HELP_COPY = {
  en: ["Opening the page…", "This page could not be loaded.", "Reload page"],
  zh: ["正在打开页面…", "无法加载此页面。", "重新加载页面"],
  es: ["Abriendo la página…", "No se pudo cargar la página.", "Volver a cargar"],
  ja: ["ページを開いています…", "ページを読み込めませんでした。", "再読み込み"],
  ko: ["페이지를 여는 중…", "페이지를 불러올 수 없습니다.", "다시 불러오기"],
};

function RoomLoading({ label }: { label: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  // Keep the sky in place. Motion and the guide still need the marker while
  // the chunk loads, but a fast local import should never flash a status page.
  if (!slow) return <div data-room-loading aria-hidden="true" />;
  return <div data-room-loading role="status" className="grid h-full place-items-center px-6 text-center font-serif text-lg" style={{ color: "var(--hint-text)" }}>{label}</div>;
}

class ChunkBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { recordFailure("ROOM_ERROR"); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
export function RouteLoader({ children, route, help = false }: { children: ReactNode; route: string; help?: boolean }) {
  const { language, t } = useLanguage();
  const copy = COPY[language];
  const [loading, failed, reload] = help ? HELP_COPY[language] : [copy[0], copy[1], copy[3]];
  const [reloading, setReloading] = useState(false);
  async function reloadRoom() {
    if (reloading) return;
    setReloading(true);
    // WebKit can retain failed module resources across a normal reload. Refresh
    // Vite's same-origin preload resources before creating a fresh module map.
    const resources = [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"],link[rel="stylesheet"]')]
      .map(link => new URL(link.href, window.location.href))
      .filter(url => url.origin === window.location.origin && /\.(?:js|css)$/.test(url.pathname));
    await Promise.allSettled(resources.map(url => fetch(url.href, { cache: "reload", credentials: "omit", signal: AbortSignal.timeout(8000) })));
    window.location.reload();
  }
  const error = <section data-room-load-error role="alert" className="hint-app-scroll h-full px-6 pb-[calc(8rem+var(--hint-safe-bottom))] pt-[calc(3rem+var(--hint-safe-top))]" style={{ color: "var(--hint-text)", background: "var(--hint-surface)" }}>
    <h1 className="font-serif text-2xl">{failed}</h1>
    <p className="mt-3 text-sm">{copy[2]}</p>
    <button className="mt-5 min-h-11 rounded-full border px-5 disabled:opacity-60" disabled={reloading} onClick={() => void reloadRoom()}>{reload}</button>
    <Link className="mt-4 flex min-h-11 items-center" href="/app">{t("common.home")}</Link>
  </section>;
  // Report the destination before the boundary handles a failed first render.
  return <>
    <ReportScreen name={failureScreen(route)} />
    <ChunkBoundary key={route} fallback={error}>
      <Suspense fallback={<RoomLoading label={loading} />}>
        {children}
      </Suspense>
    </ChunkBoundary>
  </>;
}
