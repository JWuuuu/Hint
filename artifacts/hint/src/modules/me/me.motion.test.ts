// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(`${process.cwd()}/src/modules/me/me.css`, "utf8");

afterEach(() => { document.head.innerHTML = ""; document.body.innerHTML = ""; });

it.each(["app", "system"])("keeps revealed Profile stars visible when %s reduced motion turns on", mode => {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  document.body.innerHTML = `<div class="me-page" data-reduced-motion="false">
    <section class="me-sky" data-reveal="true"><svg><g class="me-sign">
      <g class="me-sign-place" opacity="0.35"><g class="me-sign-star"><g class="me-sign-twinkle"><circle r="2" /></g></g></g>
      <line class="me-sign-line" />
    </g></svg></section></div>`;
  const star = document.querySelector(".me-sign-star")!;
  expect(getComputedStyle(star).opacity).toBe("0");
  if (mode === "app") document.querySelector<HTMLElement>(".me-page")!.dataset.reducedMotion = "true";
  else {
    // jsdom does not evaluate media preferences; apply the rules for the active preference.
    const reduced = document.createElement("style");
    reduced.textContent = Array.from(style.sheet!.cssRules)
      .filter((rule): rule is CSSMediaRule => "conditionText" in rule && rule.conditionText === "(prefers-reduced-motion: reduce)")
      .flatMap(rule => Array.from(rule.cssRules, child => child.cssText)).join("\n");
    document.head.append(reduced);
  }
  expect(getComputedStyle(star).opacity).toBe("1");
  expect(getComputedStyle(document.querySelector(".me-sign-twinkle")!).opacity).toBe("0.85");
  expect(getComputedStyle(document.querySelector(".me-sign-line")!).opacity).toBe("0.3");
  expect(document.querySelector(".me-sign-place")!.getAttribute("opacity")).toBe("0.35");
});
