import { useState, useSyncExternalStore } from "react";
import { TESTER_INVITE_COPY } from "./TesterInviteGate";
import { DEVICE_CONNECTION_COPY } from "./deviceConnectionCopy";
import { useLanguage } from "@/lib/i18n";
import { getDeviceSessionFailure, getDeviceSessionToken, readTesterInvite, saveTesterInvite, subscribeDeviceSession } from "@/lib/deviceSession";

export function DeviceConnectionStatus() {
  const { language } = useLanguage();
  const failure = useSyncExternalStore(subscribeDeviceSession, getDeviceSessionFailure, () => null);
  const [retrying, setRetrying] = useState(false);
  const [invite, setInvite] = useState(() => readTesterInvite() ?? "");
  if (!failure) return null;
  const text = DEVICE_CONNECTION_COPY[language];
  const retry = () => {
    if (retrying) return;
    setRetrying(true);
    void getDeviceSessionToken().catch(() => undefined).finally(() => setRetrying(false));
  };
  return <div role="status" className="mt-3 rounded-2xl border p-4 text-sm leading-relaxed" style={{ color: "var(--hint-text)", borderColor: "var(--hint-border)" }}>
    <p>{failure === "rateLimited" ? TESTER_INVITE_COPY[language].rateLimited : text[failure]}</p>
    {(failure === "invite" || failure === "inviteFull") && <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      saveTesterInvite(invite);
      retry();
    }}>
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span>{text.inviteLabel}</span>
        <input value={invite} onChange={event => setInvite(event.target.value)} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
          maxLength={20} className="min-h-11 rounded-xl border px-3 tracking-[0.08em]" style={{ borderColor: "var(--hint-border)", background: "transparent", color: "var(--hint-text)" }} />
      </label>
      <button type="submit" className="min-h-11 px-3 underline" disabled={retrying || !invite.trim()}>{text.connect}</button>
    </form>}
    {(failure === "storage" || failure === "unavailable" || failure === "rateLimited") && <button type="button" className="mt-2 min-h-11 px-3 underline" disabled={retrying} onClick={retry}>{text.retry}</button>}
  </div>;
}
