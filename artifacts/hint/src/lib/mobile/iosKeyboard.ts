export function usesContentSizing() {
  return document.documentElement.dataset.hintPlatform === "ios" && globalThis.CSS?.supports?.("field-sizing", "content");
}

/** Capacitor sends these window events before its delayed native resize.
 * Keep the room full height. Only the input bar needs to move. */
export function followKeyboard() {
  const root = document.documentElement;
  let inset = 0;
  let scroll: HTMLElement | null = null;

  function clearScroll() {
    scroll?.removeAttribute("data-keyboard-scroll");
    scroll = null;
  }

  function revealField() {
    const field = document.activeElement;
    if (!inset || !(field instanceof HTMLElement) ||
        !field.matches("input, textarea, [contenteditable=true]") || field.closest("[data-keyboard-bar]")) {
      clearScroll();
      return;
    }
    // Forms already scroll inside the room. Never scroll the outer WebView.
    let panel = field.parentElement;
    while (panel && panel !== document.body && !/^(auto|scroll)$/.test(getComputedStyle(panel).overflowY)) {
      panel = panel.parentElement;
    }
    if (panel !== scroll) clearScroll();
    if (!panel || panel === document.body) return;
    const bottom = window.innerHeight - inset;
    const bounds = panel.getBoundingClientRect();
    if (bounds.bottom <= bottom) return;
    scroll = panel;
    panel.setAttribute("data-keyboard-scroll", "");
    const box = field.getBoundingClientRect();
    const overflow = Math.min(box.bottom - bottom + 12, box.top - bounds.top - 12);
    if (overflow > 0) panel.scrollTop += overflow;
  }

  function setInset(height: number) {
    const next = Number.isFinite(height) && height > 0 && height < window.innerHeight ? Math.round(height) : 0;
    if (next !== inset) {
      inset = next;
      root.style.setProperty("--hint-keyboard-inset", `${inset}px`);
      root.dataset.hintKeyboard = inset ? "open" : "closed";
    }
    revealField();
  }
  const show = (event: Event) => setInset((event as Event & { keyboardHeight: number }).keyboardHeight);
  const hide = () => setInset(0);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  window.addEventListener("keyboardWillShow", show, options);
  window.addEventListener("keyboardDidShow", show, options);
  window.addEventListener("keyboardWillHide", hide, options);
  window.addEventListener("keyboardDidHide", hide, options);
  window.addEventListener("pagehide", hide, options);
  document.addEventListener("focusin", revealField, options);
  return () => {
    listeners.abort();
    hide();
  };
}
