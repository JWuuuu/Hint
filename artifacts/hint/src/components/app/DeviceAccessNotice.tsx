import { DeviceSessionError } from "../../lib/deviceSessionCore";
import { useLanguage } from "../../lib/i18n";
import { DEVICE_CONNECTION_COPY } from "./deviceConnectionCopy";

export function accessIssue(error: unknown) {
  if (error instanceof DeviceSessionError) {
    const reason = error.reason;
    if (reason !== "unavailable" && reason !== "rateLimited") return reason;
  }
  if (error && typeof error === "object" && "status" in error && error.status === 401) return "revoked";
  return null;
}

export function DeviceAccessNotice({ issue }: { issue: NonNullable<ReturnType<typeof accessIssue>> }) {
  const { language } = useLanguage();
  const copy = DEVICE_CONNECTION_COPY[language];
  const invite = issue === "invite" || issue === "inviteFull";
  return <>
    <span className="min-w-0 flex-1 py-1 text-pretty">{copy[issue]}</span>
    {(invite || issue === "storage") && <button type="button" className="min-h-11 min-w-11 shrink-0 underline"
      onClick={() => window.dispatchEvent(new Event("hint:show-invite"))}>
      {invite ? copy.connect : copy.retry}
    </button>}
  </>;
}
