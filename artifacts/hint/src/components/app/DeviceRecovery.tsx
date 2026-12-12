import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../lib/i18n";
import { checkRecoveryCode, hasInterruptedTransfer, newRecoveryCode, normalizeRecoveryCode, recoverReader, RecoveryError, saveRecoveryCode } from "../../lib/deviceRecovery";

const labels = {
  en: ["Move to this phone", "Create a recovery code", "Previous recovery code", "Save this new code outside Hint. Anyone who has it can move your account. It replaces your previous code.", "I saved the new code", "Activate code", "Move my data", "Cancel", "Code activated", "This moves server-saved data and disconnects the old phone. Local drafts and local-only readings stay there.", "Keep both codes. If the transfer went through, use the new code to try again.", "This code cannot be used. Check it and try again.", "Too many attempts. Try again later.", "Recovery is unavailable. Check your connection and try again.", "Connecting…"],
  zh: ["转移到这部手机", "创建恢复码", "原恢复码", "请在 Hint 之外妥善保存新码。持有者可转移你的账户。新码将替代原码。", "我已保存新码", "启用恢复码", "转移我的数据", "取消", "已启用恢复码", "仅转移服务器上的数据，并断开原手机的连接。草稿和仅保存在原手机上的解读不会转移。", "请保留两个码。如果转移已完成，请用新码重试。", "此码不可用，请核对后重试。", "尝试次数过多，请稍后再试。", "暂时无法恢复，请检查网络后重试。", "正在连接…"],
  es: ["Trasladar a este teléfono", "Crear un código de recuperación", "Código anterior", "Guarda el nuevo código fuera de Hint. Quien lo tenga puede trasladar tu cuenta. Reemplaza el anterior.", "Guardé el nuevo código", "Activar código", "Trasladar mis datos", "Cancelar", "Código activado", "Se trasladan los datos del servidor y se desconecta el teléfono anterior. Los borradores y las lecturas locales se quedan allí.", "Guarda ambos códigos. Si se completó el traslado, utiliza el nuevo para volver a intentarlo.", "Código no válido. Revísalo.", "Demasiados intentos. Inténtalo más tarde.", "No se puede recuperar ahora. Comprueba la conexión.", "Conectando…"],
  ja: ["この端末に移行", "復旧コードを作成", "以前の復旧コード", "新しいコードを Hint の外に保管してください。コードがあれば誰でも移行できます。以前のコードは無効になります。", "新しいコードを保存しました", "有効にする", "データを移行", "キャンセル", "有効になりました", "サーバーのデータを移行し、旧端末の接続を解除します。下書きと端末内のリーディングは移行されません。", "両方のコードを保管してください。移行済みの場合は新しいコードで再試行してください。", "コードを確認してください。", "時間をおいて再試行してください。", "復旧できません。接続を確認してください。", "接続中…"],
  ko: ["이 기기로 옮기기", "복구 코드 만들기", "기존 복구 코드", "새 코드를 Hint 밖에 보관하세요. 코드를 가진 사람은 계정을 옮길 수 있습니다. 기존 코드는 무효가 됩니다.", "새 코드를 저장했습니다", "코드 활성화", "데이터 옮기기", "취소", "코드가 활성화되었습니다", "서버에 저장된 데이터만 옮기고 기존 기기는 연결을 해제합니다. 초안과 기기에만 저장된 리딩은 남아 있습니다.", "두 코드를 보관하세요. 이전이 완료됐다면 새 코드로 다시 시도하세요.", "코드를 확인하고 다시 시도하세요.", "시도 횟수를 초과했습니다. 나중에 다시 시도하세요.", "복구할 수 없습니다. 연결을 확인하세요.", "연결 중…"],
} as const;

const transferHelp = {
  en: ["This phone couldn’t save a connection. No code was sent. Check device storage and try again.", "An earlier transfer wasn’t confirmed. Enter the replacement code you saved then. If it’s rejected, try the original. Save the new code below before continuing."],
  zh: ["此设备无法保存连接，尚未发送恢复码。请检查存储空间后重试。", "上次转移未能确认。请输入上次保存的替换码。如果被拒绝，请尝试原恢复码。继续前请保存下方的新码。"],
  es: ["Este dispositivo no pudo guardar la conexión. No se envió ningún código. Revisa el almacenamiento e inténtalo de nuevo.", "No se confirmó el traslado anterior. Introduce el código de reemplazo que guardaste entonces. Si se rechaza, prueba el original. Guarda el nuevo código de abajo antes de continuar."],
  ja: ["接続情報を保存できないため、コードを送信しませんでした。端末の空き容量を確認してください。", "前回の移行を確認できませんでした。前回保存した新しいコードを入力してください。拒否されたら元のコードをお試しください。続ける前に下の新しいコードを保存してください。"],
  ko: ["이 기기에 연결 정보를 저장할 수 없어 코드를 보내지 않았습니다. 저장 공간을 확인하고 다시 시도하세요.", "지난 이전 결과를 확인하지 못했습니다. 그때 저장한 교체 코드를 입력하세요. 거부되면 원래 코드를 사용하세요. 계속하기 전에 아래의 새 코드를 저장하세요."],
} as const;

const inviteFull = {
  en: "This invite has reached its device limit. Keep your previous code and try again when a spot opens.",
  zh: "邀请已达到设备上限。请保留原恢复码，等有空位时再试。",
  es: "La invitación alcanzó el límite de dispositivos. Guarda tu código anterior y vuelve a intentarlo cuando haya espacio.",
  ja: "招待の端末数が上限に達しました。以前の復旧コードを保管し、空きができたらもう一度お試しください。",
  ko: "초대의 기기 수 한도에 도달했습니다. 이전 복구 코드를 보관하고 자리가 나면 다시 시도하세요.",
} as const;

const statusCopy = {
  en: ["Recovery code active", "No recovery code yet", "Replace recovery code", "Check again", "Keep both codes until activation is confirmed. Tap Activate code again to confirm this same code.", "Try with the new code"],
  zh: ["恢复码已启用", "尚未设置恢复码", "更换恢复码", "重新检查", "确认启用前，请保留新旧恢复码。再次点按「启用恢复码」即可确认此码。", "用新恢复码重试"],
  es: ["Código de recuperación activo", "Aún no tienes un código", "Sustituir código", "Comprobar de nuevo", "Conserva ambos códigos hasta confirmar la activación. Pulsa de nuevo para activar este mismo código.", "Probar con el código nuevo"],
  ja: ["復旧コードは有効です", "復旧コードは未設定です", "復旧コードを変更", "再確認", "有効になるまで両方のコードを保管してください。もう一度有効化すると同じコードを確認できます。", "新しいコードで再試行"],
  ko: ["복구 코드 사용 중", "설정된 복구 코드 없음", "복구 코드 교체", "다시 확인", "활성화가 확인될 때까지 두 코드를 보관하세요. 활성화 버튼을 다시 눌러 같은 코드를 확인하세요.", "새 코드로 다시 시도"],
} as const;

export function DeviceRecovery({ transfer, disabled = false, onOpen }: { transfer: boolean; disabled?: boolean; onOpen?: (open: boolean) => void }) {
  const { language } = useLanguage();
  const [move, create, previous, instructions, saved, activate, restore, cancel, success, scope, uncertain, invalid, wait, unavailable, connecting] = labels[language];
  const [active, missing, replace, retry, unconfirmed, tryNext] = statusCopy[language];
  const [status, setStatus] = useState<"loading" | "active" | "missing" | "failed">("loading");
  const [storage, interrupted] = transferHelp[language];
  const [resuming, setResuming] = useState(false);
  const [unclear, setUnclear] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (transfer || status !== "loading") return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let live = true;
    checkRecoveryCode(controller.signal).then(
      exists => { if (live) setStatus(exists ? "active" : "missing"); },
      error => {
        if (!live) return;
        setStatus("failed");
        setMessage(error instanceof RecoveryError && error.reason === "wait" ? wait : unavailable);
      },
    ).finally(() => clearTimeout(timer));
    return () => { live = false; clearTimeout(timer); controller.abort(); };
  }, [transfer, status, wait, unavailable]);
  const [code, setCode] = useState("");
  const [replacement, setReplacement] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const waiting = useRef<AbortController | null>(null);
  useEffect(() => () => waiting.current?.abort(), []);
  const previousCode = normalizeRecoveryCode(code);
  const valid = previousCode !== "" && previousCode !== normalizeRecoveryCode(replacement);
  const ready = !disabled && !busy && confirmed && (!transfer || valid);
  function reset() {
    setUnclear(false); onOpen?.(false); setReplacement(""); setConfirmed(false); setCode(""); setMessage("");
  }
  async function submit() {
    if (!ready || lock.current) return;
    setMessage(""); lock.current = true; setBusy(true);
    try {
      if (transfer) {
        waiting.current = new AbortController();
        await recoverReader(code, replacement, waiting.current.signal);
        window.location.replace(import.meta.env.BASE_URL.replace(/\/$/, "") + "/app");
      } else {
        await saveRecoveryCode(replacement);
        reset(); setStatus("active"); setMessage(success);
      }
    } catch (error) {
      const reason = error instanceof RecoveryError ? error.reason : "unavailable";
      if (!transfer && reason === "unavailable") {
        // The server may have saved this code before the response was lost.
        setStatus("failed");
        setMessage(unconfirmed);
      } else {
        if (transfer && reason === "uncertain") { setUnclear(true); setResuming(false); }
        setMessage({ invalid, storage, wait, uncertain, unavailable, full: inviteFull[language] }[reason]);
      }
    } finally { lock.current = false; setBusy(false); }
  }
  if (!transfer && !replacement && status === "loading") return <p role="status" className="py-2 text-sm">{connecting}</p>;
  if (!transfer && !replacement && status === "failed") return <div className="py-2 text-sm">
    <p role="status">{message || unavailable}</p>
    <button type="button" className="min-h-11 underline" onClick={() => {
      setMessage(""); setStatus("loading");
    }}>{retry}</button>
  </div>;
  return <div className="grid gap-3 py-2 text-sm leading-relaxed" style={{ color: "var(--consent-ink, var(--hint-text))" }}>
    {!transfer && !replacement && (status === "active" || status === "missing") &&
      <p>{status === "active" ? active : missing}</p>}
    {!replacement ? <button type="button" className="min-h-11 underline" disabled={disabled}
      onClick={() => { setMessage(""); setResuming(transfer && hasInterruptedTransfer()); onOpen?.(true); setReplacement(newRecoveryCode()); }}>{transfer ? move : status === "active" ? replace : create}</button> : <>
      {transfer && <>
        <p>{scope}</p>
        {resuming && <p role="status">{interrupted}</p>}
        <label className="grid gap-1">{previous}
          <input className="min-h-11 rounded-xl border bg-transparent px-3 text-base" type="password" value={code}
            autoComplete="off" spellCheck={false} maxLength={64} readOnly={busy}
            aria-invalid={!!code && !valid && confirmed}
            onChange={event => { setCode(event.target.value); setMessage(""); }} />
        </label>
        {confirmed && code && !valid && <p role="alert">{invalid}</p>}
      </>}
      {transfer && unclear && <button type="button" className="min-h-11 underline" disabled={busy} onClick={() => {
        // The first transfer may have used up the previous code. Start a
        // fresh attempt and require a separate backup before sending it.
        setCode(replacement); setReplacement(newRecoveryCode()); setConfirmed(false);
        setUnclear(false); setMessage("");
      }}>{tryNext}</button>}
      <p>{instructions}</p>
      <code className="select-all break-all rounded-xl border p-3 text-base" dir="ltr">{replacement}</code>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} />{saved}
      </label>
      <button type="button" className="min-h-11 rounded-xl border font-semibold" disabled={!ready} onClick={submit}>{busy ? connecting : transfer ? restore : activate}</button>
      <button type="button" className="min-h-11 underline" disabled={busy} onClick={reset}>{cancel}</button>
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
