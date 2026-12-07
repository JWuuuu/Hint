import { useEffect, useId, useRef } from "react";

/**
 * A question asked inside the page before something that cannot be undone.
 * Focus starts on the answer that changes nothing.
 */
export function ConfirmQuestion({ question, confirmLabel, cancelLabel, onConfirm, onCancel, busy = false, confirmTestId }: {
  question: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void; busy?: boolean; confirmTestId: string;
}) {
  const id = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancel.current?.focus(); }, []);
  return <div className="me-confirm" role="group" aria-labelledby={id}>
    <p id={id}>{question}</p>
    <div className="me-confirm-actions">
      <button type="button" className="me-confirm-danger" onClick={onConfirm} disabled={busy} data-testid={confirmTestId}>{confirmLabel}</button>
      <button type="button" ref={cancel} className="me-secondary" onClick={onCancel} disabled={busy}>{cancelLabel}</button>
    </div>
  </div>;
}
