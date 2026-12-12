import { useFailureScreen } from "../../lib/mobile/failureReport";
import { recordBetaEvent } from "../../lib/betaReport";
import { DeviceRecovery } from "./DeviceRecovery";
import { recoveryEnabled } from "../../lib/releaseFeatures";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useLanguage, type HintLanguage } from "../../lib/i18n";
import { getEnrollmentRetryAt, prepareInviteConnection, getDeviceSessionFailure, getDeviceSessionToken, readTesterInvite, saveTesterInvite, subscribeDeviceSession, wasInviteRefused } from "../../lib/deviceSession";
import { useServiceConsent } from "../../lib/serviceConsent";
import { syncPendingProfile } from "../../lib/useProfile";
import { triggerFeedback } from "../../lib/feedback";
import { DEVICE_CONNECTION_COPY } from "./deviceConnectionCopy";
import "./service-consent.css";
import "./tester-invite.css";

type Copy = { slow: string; connectionTitle: string; continueOffline: string; title: string; body: string; label: string; connect: string; connecting: string; notNow: string; notNowDetail: string; invalid: string; full: string; unavailable: string; rateLimited: string; retryAt: string };
const rows: [keyof Copy, string, string, string, string, string][] = [
  ["slow", "Connecting is taking longer than usual. Your code is here. You can wait or look around while Hint connects.", "连接时间比平时长。邀请码已保留，你可以继续等待，也可以先逛逛。", "La conexión está tardando más de lo habitual. Tu código sigue aquí. Puedes esperar o explorar mientras Hint se conecta.", "接続に少し時間がかかっています。コードはそのままです。待つ間にアプリを見ることもできます。", "연결이 평소보다 오래 걸리고 있어요. 코드는 그대로 있어요. 기다리거나 먼저 둘러보세요."],
  ["connectionTitle", "Device connection", "设备连接", "Conexión del dispositivo", "端末の接続", "기기 연결"],
  ["continueOffline", "Continue offline", "离线继续", "Continuar sin conexión", "オフラインで続ける", "오프라인으로 계속"],
  ["title", "Connect to the private beta", "连接到内测版", "Conéctate a la beta privada", "プライベートベータに接続", "비공개 베타에 연결"],
  ["body", "Hint is in a private beta. Enter the code from your invitation to connect this phone. Readings, Ask Hint, check-ins and your history need it.", "Hint 目前是内测版。输入邀请中的代码即可连接这台手机。解读、Ask Hint、签到和历史记录都需要它。", "Hint está en beta privada. Escribe el código de tu invitación para conectar este teléfono. Las lecturas, Ask Hint, los registros diarios y tu historial lo necesitan.", "Hintは現在プライベートベータ中です。招待に記載のコードを入力して、この端末を接続してください。リーディング、Ask Hint、チェックイン、履歴に必要です。", "Hint는 현재 비공개 베타입니다. 초대장에 있는 코드를 입력해 이 휴대폰을 연결하세요. 리딩, Ask Hint, 체크인, 기록에 필요합니다."],
  ["label", "Tester code", "测试邀请码", "Código de prueba", "テスターコード", "테스터 코드"],
  ["connect", "Connect", "连接", "Conectar", "接続", "연결"],
  ["connecting", "Connecting…", "连接中…", "Conectando…", "接続中…", "연결 중…"],
  ["notNow", "Explore first", "先逛逛", "Explorar primero", "先に見てみる", "먼저 둘러보기"],
  ["notNowDetail", "You can look around without it. Add the code later in Profile, Settings, Storage.", "没有代码也可以先看看。之后可在「个人资料 › 设置 › 储存」中输入。", "Puedes explorar sin él. Añade el código más tarde en Perfil, Ajustes, Almacenamiento.", "コードなしでも見て回れます。あとで「プロフィール › 設定 › ストレージ」から入力できます。", "코드 없이도 둘러볼 수 있습니다. 나중에 프로필 › 설정 › 저장공간에서 입력하세요."],
  ["invalid", "That code didn’t work. Check it and try again.", "这个代码无效，请检查后再试一次。", "Ese código no funcionó. Revísalo e inténtalo de nuevo.", "このコードは使えませんでした。確認してもう一度お試しください。", "코드가 맞지 않습니다. 확인 후 다시 시도하세요."],
  ["full", "This code is already on its maximum number of phones. Ask for another one.", "这个代码已在最多数量的手机上使用，请索取新的代码。", "Este código ya está en el máximo de teléfonos. Pide otro.", "このコードは上限台数で使用されています。別のコードを依頼してください。", "이 코드는 이미 최대 기기 수에서 사용 중입니다. 다른 코드를 요청하세요."],
  ["unavailable", "Hint couldn’t reach the server. Check your connection and try again.", "Hint 无法连接服务器，请检查网络后再试。", "Hint no pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.", "サーバーに接続できませんでした。通信環境を確認してもう一度お試しください。", "서버에 연결하지 못했습니다. 연결 상태를 확인하고 다시 시도하세요."],
  ["retryAt", "Too many attempts. Try again at {time}. Your code is saved.", "尝试次数过多。请在 {time} 再试，邀请码已保留。", "Demasiados intentos. Vuelve a intentarlo a las {time}. Tu código está guardado.", "試行回数が上限に達しました。{time} にもう一度お試しください。コードは保存されています。", "시도 횟수를 초과했습니다. {time}에 다시 시도하세요. 코드는 저장되었습니다."],
  ["rateLimited", "Too many connection attempts. Keep your code here and try again later.", "连接尝试次数过多。代码已保留，请稍后重试。", "Demasiados intentos de conexión. Conserva tu código aquí e inténtalo más tarde.", "接続の試行回数が多すぎます。コードはそのままで、しばらくしてからお試しください。", "연결 시도가 너무 많습니다. 코드를 그대로 두고 나중에 다시 시도하세요."],
];
const LANGUAGES: HintLanguage[] = ["en", "zh", "es", "ja", "ko"];
export const TESTER_INVITE_COPY = Object.fromEntries(LANGUAGES.map((language, index) =>
  [language, Object.fromEntries(rows.map(row => [row[0], row[index + 1]])) as Copy])) as Record<HintLanguage, Copy>;

/** Set after this phone connected once, so later launches open the app without waiting on the check. */
const CONNECTED_KEY = "hint_device_connected_v1";
const knownConnected = () => { try { return localStorage.getItem(CONNECTED_KEY) === "1"; } catch { return false; } };
const markConnected = () => { try { localStorage.setItem(CONNECTED_KEY, "1"); } catch { /* The next launch simply checks again. */ } };

type AccessProps = {
  children: ReactNode;
  onExplore?: () => boolean;
  exploring?: boolean;
};

export function TesterInviteGate({ children, onExplore, exploring = false }: AccessProps) {
  const { granted } = useServiceConsent();
  const active = !!onExplore || granted;
  const failure = useSyncExternalStore(subscribeDeviceSession, getDeviceSessionFailure, () => null);
  const [open, setOpen] = useState(() => !knownConnected());
  const [checking, setChecking] = useState(true);
  const [dismissed, setDismissed] = useState(exploring);
  const needsCode = failure === "invite" || failure === "inviteFull";

  useEffect(() => {
    if (!active) return;
    let live = true;
    setChecking(true);
    // Existing credentials are restored without a network request. A new phone
    // sees the form immediately and cannot fall through on a timeout.
    getDeviceSessionToken("restore").then(() => {
      if (live) { markConnected(); setOpen(false); }
    }, () => { if (live) setOpen(true); }).finally(() => { if (live) setChecking(false); });
    return () => { live = false; };
  }, [active]);

  // Only an active session with permission may mirror a reviewed local profile.
  useEffect(() => {
    if (!granted || checking || failure || onExplore || (open && !dismissed)) return;
    const sync = () => { void syncPendingProfile().catch(() => { /* Keep the local copy for reconnect. */ }); };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [granted, checking, failure, open, dismissed, onExplore]);

  // Stay open through a failed attempt (a dropped connection must not close the page mid-entry).
  useEffect(() => {
    if (needsCode) setOpen(true);
  }, [failure, needsCode]);

  // While this gate is checking or asking, it stands in for the app, so the dock steps aside
  // (as it does for the permission page) instead of showing over an empty sky.
  const owns = active && (needsCode || open) && !dismissed;
  useEffect(() => {
    if (!owns) return;
    document.documentElement.dataset.hintTesterGate = "true";
    return () => { delete document.documentElement.dataset.hintTesterGate; };
  }, [owns]);

  useEffect(() => {
    function showInvite() { setOpen(true); setDismissed(false); }
    window.addEventListener("hint:show-invite", showInvite);
    return () => window.removeEventListener("hint:show-invite", showInvite);
  }, []);

  if (owns) return <TesterInviteScreen checking={checking} failure={failure} onConnected={() => setOpen(false)}
    onNotNow={onExplore ?? (() => { setDismissed(true); return true; })} />;
  return <>{children}</>;
}

function TesterInviteScreen({ checking, failure, onConnected, onNotNow }: { checking: boolean; failure: ReturnType<typeof getDeviceSessionFailure>; onConnected: () => void; onNotNow: () => boolean }) {
  useFailureScreen("tester");
  const { language } = useLanguage();
  const copy = TESTER_INVITE_COPY[language];
  const connection = DEVICE_CONNECTION_COPY[language];
  const deviceProblem = failure === "expired" || failure === "revoked" || failure === "storage" ? failure : null;
  const title = useRef<HTMLHeadingElement>(null);
  const [code, setCode] = useState(() => readTesterInvite() ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [moving, setMoving] = useState(false);
  const waiting = useRef<AbortController | null>(null);
  useEffect(() => () => waiting.current?.abort(), []);
  // The session manager shares a pending request. A replacement code needs its own attempt.
  const busy = checking || submitting;
  const retryAt = failure === "rateLimited" ? getEnrollmentRetryAt() : 0;
  const [expiredRetry, setExpiredRetry] = useState(0);
  const limited = retryAt > Date.now() && retryAt !== expiredRetry;
  useEffect(() => {
    if (!limited) return;
    const timer = window.setTimeout(() => setExpiredRetry(retryAt), retryAt - Date.now());
    return () => window.clearTimeout(timer);
  }, [limited, retryAt]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const timer = window.setTimeout(() => setSlow(true), 4_000);
    return () => window.clearTimeout(timer);
  }, [busy]);
  const [checkedCode, setCheckedCode] = useState(() => wasInviteRefused(code) ? code : "");
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  function explore() {
    if (!onNotNow()) setSaveFailed(true);
    else waiting.current?.abort();
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || limited || deviceProblem === "expired" || deviceProblem === "revoked") return;
    // A storage retry must reuse the same credential, even if its first write failed.
    if (!deviceProblem) {
      if (!code.trim()) return;
      if (!saveTesterInvite(code)) {
        setSaveFailed(true);
        triggerFeedback("warning");
        return;
      }
      setCheckedCode(code.trim());
      setSaveFailed(false);
    }
    setSubmitting(true);
    const attempt = new AbortController();
    waiting.current = attempt;
    getDeviceSessionToken("connect", attempt.signal).then(
      () => {
        if (attempt.signal.aborted) return;
        markConnected(); recordBetaEvent("connected"); triggerFeedback("success"); onConnected();
      },
      () => { if (!attempt.signal.aborted) triggerFeedback("warning"); },
    ).finally(() => setSubmitting(false));
  };
  const checked = !busy && checkedCode !== "" && checkedCode === code.trim();
  const inviteError = checked && (failure === "invite" || failure === "inviteFull");
  const problem = busy ? null : saveFailed ? connection.storage
    : inviteError ? (failure === "inviteFull" ? copy.full : copy.invalid)
    : limited ? copy.retryAt.replace("{time}", new Date(retryAt).toLocaleString(language, { dateStyle: "short", timeStyle: "medium" }))
    : failure === "rateLimited" && !retryAt ? copy.rateLimited
    : failure === "unavailable" ? copy.unavailable : null;

  return (
    <div className="hint-onboarding hint-consent hint-tester fixed inset-0 z-[80] overflow-hidden" data-testid="tester-invite">
      <div className="hint-onboarding-spotlight" aria-hidden />
      <div className="hint-onboarding-scroll hint-app-scroll relative z-10 mx-auto h-full w-full max-w-[430px] overflow-y-auto">
        <div className="hint-consent-page">
        <form style={moving ? { display: "none" } : undefined} className="flex flex-1 flex-col" aria-labelledby="hint-tester-title" onSubmit={submit} noValidate>
          <span className="hint-consent-seal" aria-hidden="true"><span>H</span></span>
          <h1 id="hint-tester-title" ref={title} tabIndex={-1}>{deviceProblem ? copy.connectionTitle : copy.title}</h1>
          {deviceProblem ? (
            <>
              <p className="hint-consent-body" role="alert">{connection[deviceProblem]}</p>
              <div className="hint-consent-actions">
                {deviceProblem === "storage" && (
                  <button type="submit" className="hint-onboarding-primary" disabled={busy}>{busy ? copy.connecting : connection.retry}</button>
                )}
                <button type="button" className={deviceProblem === "storage" ? "hint-consent-later" : "hint-onboarding-primary"} onClick={explore}>
                  {copy.continueOffline}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="hint-consent-body">{copy.body}</p>
              <label className="hint-tester-field">
                <span>{copy.label}</span>
                <input onFocus={() => prepareInviteConnection()} readOnly={submitting} value={code} onChange={event => { setCode(event.target.value); setSaveFailed(false); }} data-testid="input-tester-code"
                  autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go" maxLength={20}
                  aria-invalid={!saveFailed && inviteError ? true : undefined} aria-describedby={problem ? "hint-tester-problem" : undefined} />
              </label>
              {busy && slow && <p role="status" className="hint-consent-body">{copy.slow}</p>}
              <p id="hint-tester-problem" className="hint-tester-problem" role="alert">{problem}</p>
              <div className="hint-consent-actions">
                <button type="submit" className="hint-onboarding-primary" disabled={busy || limited || !code.trim()} data-testid="button-tester-connect">{busy ? copy.connecting : copy.connect}</button>
                <button type="button" className="hint-consent-later" onClick={explore} data-testid="button-tester-later" aria-describedby="hint-tester-later-detail">{copy.notNow}</button>
                <p id="hint-tester-later-detail" className="hint-consent-later-detail">{copy.notNowDetail}</p>
              </div>
            </>
          )}
        </form>
        {recoveryEnabled() && <DeviceRecovery transfer disabled={busy} onOpen={setMoving} />}
        </div>
      </div>
    </div>
  );
}
