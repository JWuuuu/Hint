// @vitest-environment jsdom
import type { ComponentType, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AboutView, ContactView, DisclaimerView, PrivacyPolicyView, TermsView } from "./LegalPages";
import { ME_COPY } from "../me/meCopy";
import { clearHelpOpened, clearHelpReturn, helpReturnTarget, noteHelpOpened, openedFromApp, type HelpDestination } from "../me/helpReturn";

// The five help pages are real. The shared app chrome is replaced by plain
// stand-ins that keep its title, Back link and panels.
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: "en" as const, t: (key: string) => original.TRANSLATIONS.en[key] ?? key }) };
});
vi.mock("../../components/app/AppChrome", () => ({
  AppScreen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  GlassPanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SectionLabel: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  ScreenHeader: ({ title, backHref, backLabel }: { title: string; backHref: string; backLabel: string }) =>
    <header><a href={backHref}>{backLabel}</a><h1>{title}</h1></header>,
}));

const pages: [HelpDestination, ComponentType][] = [
  ["about", AboutView], ["contact", ContactView], ["privacy", PrivacyPolicyView], ["terms", TermsView], ["disclaimer", DisclaimerView],
];
const frames = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

beforeEach(() => { clearHelpOpened(); clearHelpReturn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

for (const [id, Page] of pages) {
  it(`${id}: opened from Your space, focus lands on the page title`, async () => {
    noteHelpOpened(id);
    render(<Page />);
    const title = screen.getByRole("heading", { level: 1 });
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(openedFromApp(id)).toBe(false);
  });

  it(`${id}: a direct link does not move focus`, async () => {
    render(<Page />);
    await frames();
    expect(document.activeElement).toBe(document.body);
  });

  it(`${id}: Back goes to Settings and names the row to return to`, () => {
    const view = render(<Page />);
    const back = screen.getByRole("link", { name: "Settings" });
    expect(back.getAttribute("href")).toBe("/app/profile/settings");
    expect(helpReturnTarget()).toBeNull();
    back.addEventListener("click", event => event.preventDefault());
    fireEvent.click(back);
    expect(helpReturnTarget()).toBe(id);
    clearHelpReturn();
    // Leaving any other way (the dock, the system Back gesture) names it too.
    view.unmount();
    expect(helpReturnTarget()).toBe(id);
  });

  it(`${id}: the other four help pages are listed as rows under the reading`, () => {
    render(<Page />);
    const more = screen.getByRole("navigation", { name: ME_COPY.en.help });
    const hrefs = [...more.querySelectorAll("a")].map(link => link.getAttribute("href"));
    const expected = ["/about", "/privacy", "/terms", "/disclaimer", "/contact"].filter(href => href !== `/${id}`);
    expect(hrefs).toEqual(expected);
    fireEvent.click(more.querySelector("a")!);
    expect(openedFromApp(expected[0].slice(1) as HelpDestination)).toBe(true);
  });
}
