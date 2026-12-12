import { betaReportEnabled } from "../../../lib/betaReport";
import { BetaReportPanel } from "./BetaReportPanel";
import { useEffect, useState } from "react";
import { getDeviceSessionToken, subscribeDeviceSession } from "../../../lib/deviceSession";
import { DeviceRecovery } from "../../../components/app/DeviceRecovery";
import { ArrowLeft, ChevronDown, ChevronRight, Lock, UserRound } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "../../../lib/i18n";
import { useLocalAccount } from "../../../lib/auth";
import { profileAccessEnabled, recoveryEnabled } from "../../../lib/releaseFeatures";
import { DeviceConnectionStatus } from "../../../components/app/DeviceConnectionStatus";
import { LocalProfileSwitcher } from "../../../components/app/LocalProfileSwitcher";
import { ME_COPY } from "../meCopy";

/**
 * Device plumbing lives one step away from the personal page: connection
 * state, local profiles and the beta storage note. Profile access joins them
 * only in a build that includes the sign-in preview.
 */
export function StoragePanel({ onBack }: { onBack: () => void }) {
  const { language } = useLanguage();
  const copy = ME_COPY[language];
  const account = useLocalAccount();

  return <section className="me-edit-page me-storage-page" aria-labelledby="me-storage-heading">
    <button type="button" onClick={onBack} className="me-back"><ArrowLeft size={17} aria-hidden="true" />{copy.settings}</button>
    <header className="me-heading">
      <h1 id="me-storage-heading" tabIndex={-1}>{copy.device}</h1>
      <p>{copy.deviceDetail}</p>
    </header>
    <div className="me-device-content me-group">
      <DeviceConnectionStatus />
      {recoveryEnabled() && <RecoveryOptions />}
      <LocalProfileSwitcher />
      {betaReportEnabled() && <BetaReportPanel />}
      {profileAccessEnabled() && !account && <details className="me-access">
        <summary className="me-disclosure-summary">
          <span className="me-setting-icon" aria-hidden="true"><UserRound size={18} strokeWidth={1.5} /></span>
          <span><strong>{copy.account}</strong><span>{copy.accountDetail}</span></span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="me-access-actions">
          <Link href="/app/signup">{copy.create}<ChevronRight size={16} aria-hidden="true" /></Link>
          <Link href="/app/login?mode=login">{copy.open}<ChevronRight size={16} aria-hidden="true" /></Link>
        </div>
      </details>}
    </div>
    <p className="me-beta-note"><Lock size={13} aria-hidden="true" /><span>{copy.beta}</span></p>
  </section>;
}

function RecoveryOptions() {
  const [connected, setConnected] = useState(false);
  const [creating, setCreating] = useState(false);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    let active = true;
    const check = () => { void getDeviceSessionToken("restore").then(
      () => { if (active) setConnected(true); },
      () => { if (active) setConnected(false); },
    ); };
    check();
    const stop = subscribeDeviceSession(check);
    return () => { active = false; stop(); };
  }, []);
  return <div className="px-4">
    {(connected || creating) && !moving && <DeviceRecovery transfer={false} onOpen={setCreating} />}
    {!creating && <DeviceRecovery transfer onOpen={setMoving} />}
  </div>;
}
