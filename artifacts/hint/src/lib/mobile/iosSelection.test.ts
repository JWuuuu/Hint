// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { readFileSync } from "node:fs";

afterEach(() => {
  delete document.documentElement.dataset.hintPlatform;
  document.head.replaceChildren();
  document.body.replaceChildren();
});

it("keeps iOS reading and letter text selectable without selecting controls inside a reading", () => {
  const style = document.createElement("style");
  style.textContent = readFileSync("src/lib/mobile/ios-layout.css", "utf8");
  document.head.append(style);
  document.documentElement.dataset.hintPlatform = "ios";
  document.body.innerHTML = `
    <textarea></textarea>
    <p data-reading-text>Ask</p>
    <section data-reading-text>
      <p>Tarot</p>
      <button><p>Open</p></button>
    </section>
    <article class="receipt-reading"><p>Letter</p></article>
    <div class="astro-letter"><p>Astrology</p></div>
    <div class="hint-guide-slot"><canvas></canvas></div>
    <div role="button"><span>Tile</span></div>
    <img alt="Card" />
  `;
  const selection = (selector: string) => getComputedStyle(document.querySelector(selector)!).userSelect;
  for (const selector of ["textarea", "p[data-reading-text]", "section > p", "article p", ".astro-letter p"]) {
    expect(selection(selector), selector).toBe("text");
  }
  for (const selector of ["body", "button", "button p", ".hint-guide-slot", "canvas", "[role=button] span", "img"]) {
    expect(selection(selector), selector).toBe("none");
  }
});
