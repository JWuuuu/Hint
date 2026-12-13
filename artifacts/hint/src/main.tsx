import { startBetaReport } from "./lib/betaReport";
import { createRoot } from "react-dom/client";
import App from "./App";
import { LanguageProvider, LanguageRecovery, prepareLanguage } from "./lib/i18n";
import { configureApiClient } from "./lib/api";
import { configureMobileRuntime } from "./lib/mobile/runtime";
import { configureNativeDeepLinks } from "./lib/mobile/deepLinks";
import { initializeLocalIdentity } from "./lib/identity";
import { DevicePreview, shouldShowDevicePreview } from "./components/dev/DevicePreview";
import { CrashReportPrompt } from "./components/app/CrashReportPrompt";
import { recordFailure, startFailureReport } from "./lib/mobile/failureReport";
import { IdentityRecovery } from "./components/app/IdentityRecovery";
import { captureTesterInviteFromUrl } from "./lib/deviceSession";
import "./index.css";
import "./lib/mobile/ios-layout.css";
import "./lib/mobile/ipad.css";
import "./lib/mobile/dynamic-type.css";

startFailureReport();
configureMobileRuntime();
captureTesterInviteFromUrl();
const root = createRoot(document.getElementById("root")!);
void Promise.all([initializeLocalIdentity(), prepareLanguage().catch(() => null)]).then(([, initialLanguage]) => {
  if (!initialLanguage) {
    root.render(<LanguageRecovery />);
    return;
  }
  startBetaReport();
  configureApiClient();
  void configureNativeDeepLinks().catch(() => {
    // Routes remain usable manually if the native bridge cannot register a listener.
  });
  root.render(
    import.meta.env.MODE !== "mobile" && shouldShowDevicePreview() ? <DevicePreview /> : <App initialLanguage={initialLanguage} />,
  );
}).catch(() => {
  recordFailure("STARTUP_ERROR");
  root.render(
    <LanguageProvider><IdentityRecovery /><CrashReportPrompt /></LanguageProvider>,
  );
});
