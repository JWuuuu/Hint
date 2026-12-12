// WKWebView resolves this system font against the app's current iOS text size.
// Measure its em separately so rem-based card sizes and safe areas never scale.
export function observeDynamicType() {
  const root = document.documentElement;
  const probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;font:-apple-system-body;width:1em;height:0";
  document.body.append(probe);

  const update = () => {
    const size = probe.getBoundingClientRect().width;
    // The standard iOS body is 17pt. Leave the original type at standard or smaller sizes.
    if (size > 17) {
      root.style.setProperty("--hint-type-scale", String(size / 17));
      root.dataset.hintLargeText = "true";
    } else {
      root.style.removeProperty("--hint-type-scale");
      delete root.dataset.hintLargeText;
    }
  };

  const observer = new ResizeObserver(update);
  observer.observe(probe);
  document.addEventListener("visibilitychange", update);
  update();
  return () => {
    observer.disconnect();
    document.removeEventListener("visibilitychange", update);
    probe.remove();
    root.style.removeProperty("--hint-type-scale");
    delete root.dataset.hintLargeText;
  };
}
