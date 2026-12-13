import { useEffect, useRef, useState } from "react";
import { takePreviousCrash } from "../../lib/mobile/failureReport";

type Report = typeof import("./FailureReport");

export function CrashReportPrompt() {
  const [report, setReport] = useState<Report>();
  const check = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    let active = true;
    check.current ??= takePreviousCrash();
    // A normal launch needs the crash check, but not the dialog or its focus trap.
    void check.current.then(async crashed => {
      if (!active || !crashed) return;
      const dialog = await import("./FailureReport");
      if (active) setReport(dialog);
    }).catch(() => { /* A missing dialog must not prevent launch. Settings can still copy a report. */ });
    return () => { active = false; };
  }, []);
  return report ? <report.CrashReportDialog /> : null;
}
