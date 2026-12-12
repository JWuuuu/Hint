import { useState, useSyncExternalStore } from "react";
import { TESTER_INVITE_COPY } from "./TesterInviteGate";
import { DEVICE_CONNECTION_COPY } from "./deviceConnectionCopy";
import { useLanguage } from "@/lib/i18n";
import { getDeviceSessionFailure, getDeviceSessionToken, readTesterInvite, saveTesterInvite, subscribeDeviceSession, wasInviteRefused } from "@/lib/deviceSession";

export function DeviceConnectionStatus() {
  const { language } = useLanguage();
  const failure = useSyncExternalStore(subscribeDeviceSession, getDeviceSessionFailure, () => null);
  const [retrying, setRetrying] = useState(false);
  const [invite, setInvite] = useState(() => readTesterInvite() ?? "");
  const [checkedInvite, setCheckedInvite] = useState(() => wasInviteRefused(invite) ? invite : "");
  const [saveFailed, setSaveFailed] = useState(false);
  if (!failure) return null;
  const text = DEVICE_CONNECTION_COPY[language];
  const checkingInvite = failure === "invite" || failure === "inviteFull";
  const checked = !retrying && checkedInvite !== "" && checkedInvite === invite.trim();
  const message = failure === "rateLimited" ? TESTER_INVITE_COPY[language].rateLimited
    : !checkingInvite ? text[failure]
    : saveFailed ? text.storage
    : !checked ? text.invite
    : failure === "inviteFull" ? text.inviteFull : TESTER_INVITE_COPY[language].invalid;
  const retry = () => {
    if (retrying) return;
    setRetrying(true);
    void getDeviceSessionToken().catch(() => undefined).finally(() => setRetrying(false));
  };
  return <div role="status" className="mt-3 rounded-2xl border p-4 text-sm leading-relaxed" style={{ color: "var(--hint-text)", borderColor: "var(--hint-border)" }}>
    <p>{message}</p>
    {checkingInvite && <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (retrying || !invite.trim()) return;
      if (!saveTesterInvite(invite)) { setSaveFailed(true); return; }
      setSaveFailed(false);
      setCheckedInvite(invite.trim());
      retry();
    }}>
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span>{text.inviteLabel}</span>
        <input readOnly={retrying} value={invite} onChange={event => { setInvite(event.target.value); setSaveFailed(false); }} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
          maxLength={20} className="min-h-11 rounded-xl border px-3 tracking-[0.08em]" style={{ borderColor: "var(--hint-border)", background: "transparent", color: "var(--hint-text)" }} />
      </label>
      <button type="submit" className="min-h-11 px-3 underline" disabled={retrying || !invite.trim()}>{text.connect}</button>
    </form>}
    {(failure === "storage" || failure === "unavailable" || failure === "rateLimited") && <button type="button" className="mt-2 min-h-11 px-3 underline" disabled={retrying} onClick={retry}>{text.retry}</button>}
  </div>;
}
