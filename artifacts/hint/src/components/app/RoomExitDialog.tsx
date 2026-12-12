import { useRef, type RefObject } from "react";
import { Dialog, DialogPortal, DialogOverlay, DialogSurface, DialogTitle, DialogDescription } from "../ui/dialog";
import { useLanguage } from "../../lib/i18n";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { ROOM_EXIT_COPY } from "./roomExitCopy";
import "./room-visits.css";

type Props = {
  open: boolean;
  source?: string;
  cancel: () => void;
  leave: () => void;
  restoreFocus: RefObject<HTMLElement | null>;
};

export default function RoomExitDialog({ open, source, cancel, leave, restoreFocus }: Props) {
  const { language } = useLanguage();
  const { reduced } = useMotionPolicy();
  const copy = ROOM_EXIT_COPY[language];
  const staying = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={open => { if (!open) cancel(); }}>
      <DialogPortal>
        <DialogOverlay className="hint-room-exit-overlay" data-reduced={reduced} />
        <DialogSurface className="hint-room-exit-panel" data-room-exit-dialog data-reduced={reduced}
          onOpenAutoFocus={event => { event.preventDefault(); staying.current?.focus(); }}
          onCloseAutoFocus={event => { event.preventDefault(); if (restoreFocus.current?.isConnected) restoreFocus.current.focus(); }}>
          <span className="hint-room-exit-seal" aria-hidden="true">✦</span>
          <DialogTitle className="hint-room-exit-title">{source ? copy.title : copy.leftTitle}</DialogTitle>
          <DialogDescription className="hint-room-exit-description">{source ? source === "tarot" ? copy.tarot : copy.other : copy.left}</DialogDescription>
          <p className="hint-room-exit-kept">{copy.kept}</p>
          <div className="hint-room-exit-actions">
            <button ref={staying} type="button" onClick={cancel}>{source ? copy.stay : copy.okay}</button>
            {source && <button type="button" data-primary onClick={leave}>{copy.leave}</button>}
          </div>
        </DialogSurface>
      </DialogPortal>
    </Dialog>
  );
}
