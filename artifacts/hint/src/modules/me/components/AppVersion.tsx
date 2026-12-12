import { useEffect, useState } from "react";
import { useLanguage } from "../../../lib/i18n";
import { isNativeShell } from "../../../lib/mobile/runtime";
import { ME_COPY } from "../meCopy";

export function AppVersion() {
  const { language } = useLanguage();
  const [info, setInfo] = useState<{ version: string; build: string }>();

  useEffect(() => {
    if (!isNativeShell()) return;
    // The installed bundle knows the build number assigned for this upload.
    void import("@capacitor/app").then(({ App }) => App.getInfo()).then(setInfo).catch(() => {
      // Never substitute the workspace package version for an unknown build.
    });
  }, []);

  if (!info?.version || !info.build) return null;
  return <small>{ME_COPY[language].version.replace("{version}", info.version).replace("{build}", info.build)}</small>;
}
