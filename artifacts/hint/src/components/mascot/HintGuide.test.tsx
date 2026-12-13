// @vitest-environment jsdom
import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { LanguageProvider } from "../../lib/i18n";
import { guideNotes, nextGuideNote } from "./guideNotes";
import { NOTE_MS, TAP_GAP_MS } from "./useGuideTaps";
import { navigate } from "wouter/use-browser-location";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HintGuideProvider, HintGuideSlot, IDLE_YAWN_MS, PET_HOLD_MS, useHintGuideGesture, useHintGuidePlayback } from "./HintGuide";
import { askGuideContext, voiceGuideContext } from "./hintGuideContext";
import { HintCornerLayer, RoomCompanion } from "./RoomCompanion";

const state = vi.hoisted(() => ({
  policy: { reduced: false, pageVisible: true },
  player: { setContext: vi.fn(), setAnchor: vi.fn(), setDelivery: vi.fn(), setMotionPolicy: vi.fn(), react: vi.fn(), acknowledge: vi.fn(), playGesture: vi.fn(), cancelGestures: vi.fn(), destroy: vi.fn(), pause: vi.fn(), resume: vi.fn(), setSpeed: vi.fn() },
  createPlayer: vi.fn(),
}));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => state.policy }));
vi.mock("../../lib/feedback", () => ({ triggerFeedback: vi.fn() }));
vi.mock("../../../mascot-library/versions/v3.2/src/index", () => ({ createHintScenePlayer: state.createPlayer }));
vi.mock("../../../mascot-library/versions/v3.2/preview/hint-assets.js", () => ({ assets: { images: { "empty-rest": "/empty.png", "approved-rest": "/rest.png", "expression-body": "/body.png" } } }));

beforeEach(() => {
  state.policy = { reduced: false, pageVisible: true };
  vi.clearAllMocks();state.createPlayer.mockResolvedValue(state.player);
  state.player.pause.mockReset();state.player.resume.mockReset();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute("data-hint-guide-slot")
      ? { x: 20, y: 40, left: 20, top: 40, right: 180, bottom: 200, width: 160, height: 160, toJSON() {} }
      : { x: 0, y: 0, left: 0, top: 0, right: 1024, bottom: 768, width: 1024, height: 768, toJSON() {} };
  });
});
afterEach(() => { cleanup();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();window.history.replaceState({}, "", "/"); });

it("lets the scene coordinator decide priority for explicit app feedback", async () => {
  function SavedCard() {
    const playGesture = useHintGuideGesture();
    return <button onClick={() => playGesture?.("celebration")}>Save card</button>;
  }
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} /><SavedCard /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  fireEvent.click(view.getByRole("button", { name: "Save card" }));
  expect(state.player.playGesture).toHaveBeenCalledWith("celebration");
});

function Scene({ voice = false, active = true, enabled = true }: { voice?: boolean; active?: boolean; enabled?: boolean }) {
  return <HintGuideProvider enabled={enabled}>
    {active && <HintGuideSlot context={askGuideContext({ messageCount: 1, thinking: true })} fallback={<span>Original invitation</span>} />}
    {voice && <HintGuideSlot priority={100} context={voiceGuideContext("listening", "idle")} />}
  </HintGuideProvider>;
}

it("lets a noninteractive dock yield the single actor to delivery and recover its ownership", async () => {
  const context = { ...askGuideContext({ messageCount: 0, thinking: false }), room: "home" as const, resting: true };
  const target = { current: document.createElement("div") }; document.body.append(target.current);
  function DockScene({ delivering = false }: { delivering?: boolean }) {
    return <HintGuideProvider enabled>
      <HintGuideSlot priority={35} context={context} className="corner" />
      <a href="/app/ask"><HintGuideSlot priority={70} context={context} interactive={false} className="dock" />Ask</a>
      {delivering && <HintGuideSlot priority={210} context={context} delivery={{key:"letter", cardBack:"/card.png", target, done:false}} className="delivery" />}
    </HintGuideProvider>;
  }
  const view = render(<DockScene />);
  await waitFor(() => expect(view.container.querySelector(".dock")?.getAttribute("data-guide-selected")).toBe("true"));
  expect(view.container.querySelector("a button")).toBeNull();
  expect(view.container.querySelector(".corner")?.hasAttribute("data-guide-selected")).toBe(false);
  view.rerender(<DockScene delivering />);
  await waitFor(() => expect(view.container.querySelector(".delivery")?.getAttribute("data-guide-selected")).toBe("true"));
  expect(view.container.querySelector(".dock")?.hasAttribute("data-guide-selected")).toBe(false);
  expect(state.player.setDelivery).toHaveBeenLastCalledWith(expect.objectContaining({key:"letter",done:false}));
  view.rerender(<DockScene />);
  await waitFor(() => expect(view.container.querySelector(".dock")?.getAttribute("data-guide-selected")).toBe("true"));
  expect(state.createPlayer).toHaveBeenCalledTimes(1);
  expect(state.player.setDelivery).toHaveBeenLastCalledWith(null);
  target.current.remove();
});

it("keeps the original invitation and avoids loading assets when disabled", async () => {
  const view = render(<Scene enabled={false} />);
  expect(view.getByText("Original invitation")).toBeTruthy();
  expect(view.container.querySelector("canvas")).toBeNull();
  await act(async () => {});
  expect(state.createPlayer).not.toHaveBeenCalled();
});

it("keeps one player through voice priority, return, exit, and native suspension", async () => {
  const view = render(<Scene />);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "ask", phase: "thinking", hasMessages: true })));
  const canvas = view.container.querySelector("canvas");
  await act(async () => view.rerender(<Scene voice />));
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "voice", phase: "listening" }));
  expect(view.container.querySelector("canvas")).toBe(canvas);
  expect(view.getByTestId("hint-guide-layer").style.zIndex).toBe("100");
  fireEvent.click(view.getAllByRole("button", { name: "Hint" }).at(-1)!);
  expect(state.player.react).toHaveBeenCalledTimes(1);
  state.policy = { reduced: true, pageVisible: false };view.rerender(<Scene voice />);
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: true, visible: false });
  state.policy = { reduced: false, pageVisible: true };await act(async () => view.rerender(<Scene />));
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "ask", phase: "thinking", hasMessages: true }));
  await act(async () => view.rerender(<Scene active={false} />));
  expect(state.player.setContext).toHaveBeenLastCalledWith({ room: "away", phase: "idle", audioPlaying: false });
  expect(state.createPlayer).toHaveBeenCalledTimes(1);
  view.unmount();expect(state.player.destroy).toHaveBeenCalledTimes(1);
});

it("cleans up a player that finishes loading after its screen is unmounted", async () => {
  let finish!: (player: typeof state.player) => void;
  state.createPlayer.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<Scene />);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  view.unmount();await act(async () => { finish(state.player); });
  expect(state.player.destroy).toHaveBeenCalledTimes(1);
  expect(state.player.setContext).not.toHaveBeenCalled();
});

it("returns to the existing UI if the player cannot load", async () => {
  state.createPlayer.mockRejectedValue(new Error("Asset unavailable"));
  const view = render(<Scene />);
  await waitFor(() => expect(view.getByText("Original invitation")).toBeTruthy());
  expect(view.container.querySelector("canvas")).toBeNull();
});

it("loads the production guide by default and keeps it through navigation", async () => {
  vi.stubEnv("VITE_HINT_GUIDE_V32", undefined);vi.stubEnv("DEV", false);
  window.history.replaceState({}, "", "/app/ask");
  const content = <HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} />;
  const view = render(<HintGuideProvider>{content}</HintGuideProvider>);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  window.history.replaceState({}, "", "/app");
  view.rerender(<HintGuideProvider>{content}</HintGuideProvider>);
  expect(view.container.querySelector("canvas")).toBeTruthy();
  expect(state.player.destroy).not.toHaveBeenCalled();
});

it("honors the build opt-out even when a legacy preview query is present", async () => {
  vi.stubEnv("VITE_HINT_GUIDE_V32", "0");
  window.history.replaceState({}, "", "/app/ask?hintGuide=v3.2");
  const view = render(<HintGuideProvider><HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} fallback={<span>Original invitation</span>} /></HintGuideProvider>);
  expect(view.getByText("Original invitation")).toBeTruthy();
  await act(async () => {});
  expect(state.createPlayer).not.toHaveBeenCalled();
});

it("measures the real delivery target and removes it when the overlay closes", async () => {
  const target = document.createElement("div");document.body.append(target);
  const delivery = { key: "today:moon", cardBack: "/actual-back.png", done: false, target: { current: target } };
  const context = { ...askGuideContext({ messageCount: 0, thinking: false }), room: "home" as const };
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={context} delivery={delivery} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setDelivery).toHaveBeenCalledWith(expect.objectContaining({ key: "today:moon", cardBack: "/actual-back.png", done: false, card: { x: 0, y: 0, width: 1, height: 1 } })));
  await act(async () => view.rerender(<HintGuideProvider enabled><HintGuideSlot context={context} delivery={{ ...delivery, done: true }} /></HintGuideProvider>));
  expect(state.player.setDelivery).toHaveBeenLastCalledWith(expect.objectContaining({ done: true }));
  await act(async () => view.rerender(<HintGuideProvider enabled><HintGuideSlot context={context} /></HintGuideProvider>));
  expect(state.player.setDelivery).toHaveBeenLastCalledWith(null);target.remove();
});

it("finishes an open delivery when its header scrolls away but still pauses with the app", async () => {
  const target = document.createElement("div");document.body.append(target);
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute("data-hint-guide-slot")) return { x: 150, y: -100, left: 150, top: -100, right: 222, bottom: -28, width: 72, height: 72, toJSON() {} };
    if (this === target) return { x: 116, y: 20, left: 116, top: 20, right: 258, bottom: 248, width: 142, height: 228, toJSON() {} };
    return { x: 0, y: 0, left: 0, top: 0, right: 375, bottom: 667, width: 375, height: 667, toJSON() {} };
  });
  const delivery = { key: "today:moon", cardBack: "/actual-back.png", done: false, target: { current: target } };
  const context = { ...askGuideContext({ messageCount: 0, thinking: false }), room: "home" as const };
  const content = (done = false) => <HintGuideProvider enabled><HintGuideSlot context={context} delivery={{ ...delivery, done }} /></HintGuideProvider>;
  const view = render(content());
  await waitFor(() => expect(state.player.setDelivery).toHaveBeenCalledWith(expect.objectContaining({ done: false })));
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: true });
  state.policy = { reduced: false, pageVisible: false };view.rerender(content());
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: false });
  state.policy = { reduced: false, pageVisible: true };view.rerender(content());
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: true });
  await act(async () => view.rerender(content(true)));
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: false });
  target.remove();
});

it("shares an inspection pause with the card and really resumes when Continue clears the hold", async () => {
  vi.stubEnv("DEV", true);
  const onPauseChange = vi.fn();
  function Playback() {
    const { paused, speed } = useHintGuidePlayback();
    return <output aria-label="Review state">{paused ? "paused" : "playing"}:{speed}</output>;
  }
  const content = (holdAt: number | undefined, paused = false) => <HintGuideProvider enabled review={{ speed: 0.5, holdAt, paused, onPauseChange }}>
    <HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} /><Playback />
  </HintGuideProvider>;
  const view = render(content(2.1));
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  expect(state.player.setSpeed).toHaveBeenCalledWith(0.5);
  const onFrame = state.createPlayer.mock.calls[0][1].onFrame;
  const frame = { actor: { x: 0, y: 0, width: 0.2, height: 0.2 },
    state: { placement: "dock", context: { phase: "idle" }, paused: false, clock: 2.2 },
    shadow: { x: 0, y: 0, width: 0.2, opacity: 1 }, letter: "holding",
    delivery: { key: "today:moon", phase: "offering", time: 2.2, handoff: 0 } };
  // A real pause synchronously draws another frame. That redraw must not
  // re-arm the breakpoint or issue a second controlled pause notification.
  state.player.pause.mockImplementation(() => onFrame(frame));
  await act(async () => { onFrame(frame); });
  expect(onPauseChange).toHaveBeenCalledExactlyOnceWith(true);
  expect(view.getByLabelText("Review state").textContent).toBe("paused:0.5");
  view.rerender(content(2.1, true));
  await act(async () => {});
  expect(onPauseChange).toHaveBeenCalledTimes(1);
  state.player.resume.mockClear();view.rerender(content(undefined, false));
  expect(state.player.resume).toHaveBeenCalledTimes(1);
  expect(view.getByLabelText("Review state").textContent).toBe("playing:0.5");
  await act(async () => { onFrame(frame); });
  expect(onPauseChange).toHaveBeenCalledTimes(1);
  expect(state.createPlayer).toHaveBeenCalledTimes(1);
});

it("replaces a keyboard slot without an intermediate departure or cancelled delivery", async () => {
  const target = document.createElement("div");document.body.append(target);
  const context = { ...askGuideContext({ messageCount: 1, thinking: true }), room: "home" as const };
  const delivery = { key: "today:moon", cardBack: "/back.png", done: false, target: { current: target } };
  const content = (compact: boolean) => <HintGuideProvider enabled>
    {compact ? <HintGuideSlot key="compact" context={context} delivery={delivery} className="h-24 w-24" />
      : <HintGuideSlot key="large" context={context} delivery={delivery} className="h-60 w-60" />}
  </HintGuideProvider>;
  const view = render(content(false));
  await waitFor(() => expect(state.player.setDelivery).toHaveBeenCalled());
  state.player.setContext.mockClear();state.player.setDelivery.mockClear();
  await act(async () => view.rerender(content(true)));
  expect(state.player.setContext).toHaveBeenCalledTimes(1);
  expect(state.player.setContext).toHaveBeenCalledWith(context);
  expect(state.player.setDelivery).not.toHaveBeenCalledWith(null);
  expect(state.player.setDelivery).toHaveBeenCalledWith(expect.objectContaining({ key: "today:moon", done: false }));
  expect(state.createPlayer).toHaveBeenCalledTimes(1);target.remove();
});

type Box = { left: number; top: number; width: number; height: number };
const rect = ({ left, top, width, height }: Box) => ({ x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON() {} });
/** A 375x667 phone stage whose scroll body sits between a fixed header and footer. */
function phone(slot: () => Box, extra: (element: HTMLElement) => Box | undefined = () => undefined) {
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute("data-hint-guide-slot")) return rect(slot());
    if (this.dataset.testid === "scroll-body") return rect({ left: 0, top: 92, width: 375, height: 477.5 });
    return rect(extra(this) ?? { left: 0, top: 0, width: 375, height: 667 });
  });
}
function ScrollRoom({ compact = false, children }: { compact?: boolean; children?: ReactNode }) {
  const context = askGuideContext({ messageCount: 0, thinking: false });
  return <HintGuideProvider enabled>
    {compact && <HintGuideSlot key="compact" context={context} className="h-24 w-24" />}
    <div data-testid="scroll-body" style={{ overflowX: "hidden", overflowY: "auto" }}>
      {!compact && <HintGuideSlot key="large" context={context} className="h-60 w-60" />}
      {children}
    </div>
  </HintGuideProvider>;
}
function frames() {
  const queue = new Map<number, FrameRequestCallback>();let next = 0;
  vi.stubGlobal("requestAnimationFrame", vi.fn((callback: FrameRequestCallback) => { queue.set(++next, callback);return next; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn((id: number) => { queue.delete(id); }));
  return { queue, run() { const pending = [...queue.values()];queue.clear();pending.forEach(callback => callback(performance.now())); } };
}
const roomMotion = (active: boolean, id = "1") => window.dispatchEvent(new CustomEvent("hint:room-motion", { detail: { id, active } }));
// Anchors are normalized to the window, which jsdom reports without a visual viewport.
const anchor = (x: number, y: number, width: number) => ({ x: x / window.innerWidth, y: y / window.innerHeight, width: width / window.innerWidth });

it("follows the voice stage when opening the transcript moves a fixed-size guide", async () => {
  let top = 192;
  phone(() => ({ left: 152, top, width: 70, height: 70 }));
  const observe = vi.fn();
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe = observe;
    unobserve() {}
    disconnect() {}
  });
  const view = render(<HintGuideProvider enabled>
    <div data-voice-stage><HintGuideSlot context={voiceGuideContext("listening", "idle")} /></div>
  </HintGuideProvider>);
  await waitFor(() => expect(observe).toHaveBeenCalledWith(view.container.querySelector("[data-voice-stage]")));
  top = 100;
  act(() => resize());
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(187, 135, 70), { followLayout: true });
});

it("moves directly into the smaller paused slot while the voice clock is frozen", async () => {
  let box = { left: 71, top: 128, width: 233, height: 233 };
  phone(() => box);
  const conversation = (phase: "listening" | "paused") => <HintGuideProvider enabled>
    <HintGuideSlot context={voiceGuideContext(phase, "idle")} />
  </HintGuideProvider>;
  const view = render(conversation("listening"));
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  box = { left: 130, top: 178, width: 114, height: 114 };
  await act(async () => view.rerender(conversation("paused")));
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(187, 235, 114), { followLayout: true });
});

it("clips the guide to its scrolling body instead of painting over the fixed header", async () => {
  let slot: Box = { left: 67.5, top: -80.667, width: 240, height: 240 };
  phone(() => slot);
  const view = render(<ScrollRoom />);
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  const layer = view.getByTestId("hint-guide-layer");
  expect(layer.dataset.clip).toBe("inset(92px 0px 97.5px 0px)");
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: true });
  // The canvas keeps its own entrance mask inside the layer's scroll clip.
  const onFrame = state.createPlayer.mock.calls[0][1].onFrame;
  onFrame({ actor: { x: 0, y: 0, width: 0.2, height: 0.2 }, state: { placement: "dock", context: { phase: "idle" }, paused: false, clock: 1, transitioning: false },
    shadow: { x: 0, y: 0, width: 0.2, opacity: 1 }, letter: "delivered", intro: { phase: "rise", maskY: 0.5, logoOpacity: 1, logo: { x: 0.5, y: 0.5, width: 0.3 },
      actor: { opacity: 1, front: false }, shadow: { opacity: 1 } } });
  expect(view.container.querySelector("canvas")!.style.clipPath).toBe("inset(0 0 50% 0)");
  expect(layer.dataset.clip).toBe("inset(92px 0px 97.5px 0px)");
  // Within the phone but entirely under the header: nothing is reachable.
  slot = { left: 67.5, top: -180, width: 240, height: 240 };
  await act(async () => { fireEvent.scroll(window); });
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: false });
  expect(layer.dataset.clip).toBe("inset(92px 0px 97.5px 0px)");
  slot = { left: 67.5, top: 120, width: 240, height: 240 };
  await act(async () => { fireEvent.scroll(window); });
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: true });
});

it("fades Hint at the scroll edge and clears the fade when she moves into a header", async () => {
  let slot = { left: 275, top: 48, width: 80, height: 80 };
  phone(() => slot);
  const view = render(<ScrollRoom />);
  const body = view.getByTestId("scroll-body");
  body.setAttribute("data-guide-fade", "");
  body.style.setProperty("--hint-scroll-fade", "8px");
  const layer = view.getByTestId("hint-guide-layer");
  await waitFor(() => expect(layer.style.maskImage).toContain("transparent 92px"));
  expect(layer.style.maskImage).toContain("black 100px");
  expect(layer.dataset.clip).toBe("inset(92px 0px 97.5px 0px)");

  slot = { ...slot, top: 12 };
  fireEvent.scroll(body);
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: false });

  await act(async () => view.rerender(<ScrollRoom compact />));
  expect(layer.style.maskImage).toBe("");
  expect(layer.dataset.clip).toBe("none");
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: true });
});

it("keeps one canvas and player when the keyboard swaps in a compact slot outside the scroll body", async () => {
  phone(() => ({ left: 67.5, top: 40, width: 240, height: 240 }));
  const view = render(<ScrollRoom />);
  await waitFor(() => expect(view.getByTestId("hint-guide-layer").dataset.clip).toBe("inset(92px 0px 97.5px 0px)"));
  const canvas = view.container.querySelector("canvas");
  state.player.setContext.mockClear();
  await act(async () => view.rerender(<ScrollRoom compact />));
  expect(view.getByTestId("hint-guide-layer").dataset.clip).toBe("none");
  expect(view.container.querySelector("canvas")).toBe(canvas);
  expect(state.player.setContext).toHaveBeenCalledTimes(1);
  expect(state.createPlayer).toHaveBeenCalledTimes(1);
});

it("lets an open delivery use its modal instead of the header slot that scrolled away", async () => {
  const target = document.createElement("div");
  const view = render(<HintGuideProvider enabled>
    <div data-testid="modal" style={{ position: "fixed", overflowY: "auto" }}>
      <HintGuideSlot context={{ ...askGuideContext({ messageCount: 0, thinking: false }), room: "home" }} delivery={{ key: "today:moon", cardBack: "/back.png", done: false, target: { current: target } }} />
    </div>
  </HintGuideProvider>);
  view.getByTestId("modal").append(target);
  phone(() => ({ left: 150, top: -100, width: 72, height: 72 }), element =>
    element === target ? { left: 116, top: 20, width: 142, height: 228 } : element.dataset.testid === "modal" ? { left: 0, top: 0, width: 375, height: 600 } : undefined);
  await act(async () => { fireEvent.scroll(window); });
  await waitFor(() => expect(state.player.setDelivery).toHaveBeenCalledWith(expect.objectContaining({ done: false })));
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: true });
  expect(view.getByTestId("hint-guide-layer").dataset.clip).toBe("inset(0px 0px 67px 0px)");
});

it("follows a moving room entrance every frame and settles at its final place", async () => {
  const raf = frames();
  let slot: Box = { left: 67.5, top: 120, width: 240, height: 240 };
  phone(() => slot);
  render(<ScrollRoom />);
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  state.player.setAnchor.mockClear();state.player.setContext.mockClear();
  act(() => roomMotion(true));
  expect(raf.queue.size).toBe(1);
  // A native transform and scale move the slot with no resize or scroll event.
  slot = { left: 60, top: 150, width: 260, height: 260 };
  act(() => raf.run());
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(190, 280, 260), { followLayout: true });
  slot = { left: 64, top: 135, width: 250, height: 250 };
  act(() => raf.run());
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(189, 260, 250), { followLayout: true });
  expect(raf.queue.size).toBe(1);
  slot = { left: 67.5, top: 120, width: 240, height: 240 };
  await act(async () => roomMotion(false));
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(187.5, 240, 240), { followLayout: true });
  expect(raf.queue.size).toBe(0);
  // Positioning never restarts the scene or its context.
  expect(state.player.setContext).not.toHaveBeenCalled();
  expect(state.createPlayer).toHaveBeenCalledTimes(1);
});

it("captures the final place when an entrance is cancelled and stops tracking when hidden", async () => {
  const raf = frames();
  let slot: Box = { left: 67.5, top: 120, width: 240, height: 240 };
  phone(() => slot);
  const view = render(<ScrollRoom />);
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  act(() => roomMotion(true, "1"));
  act(() => raf.run());
  // A newer entrance replaces a cancelled one; tracking continues for it alone.
  act(() => { roomMotion(true, "2");roomMotion(false, "1"); });
  expect(raf.queue.size).toBe(1);
  state.policy = { reduced: false, pageVisible: false };view.rerender(<ScrollRoom />);
  // The pending frame measures the final place once, then stops.
  slot = { left: 70, top: 100, width: 240, height: 240 };
  act(() => raf.run());
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(190, 220, 240), { followLayout: true });
  expect(raf.queue.size).toBe(0);
  state.policy = { reduced: false, pageVisible: true };view.rerender(<ScrollRoom />);
  act(() => raf.run());
  expect(raf.queue.size).toBe(0);
});

it("resumes tracking an entrance whose first frame ran before the player was ready", async () => {
  const raf = frames();
  let finish!: (player: typeof state.player) => void;
  state.createPlayer.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  let slot: Box = { left: 60, top: 150, width: 260, height: 260 };
  phone(() => slot);
  render(<ScrollRoom />);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  act(() => roomMotion(true));
  // A cold first request: the early frame finds no player and schedules nothing more.
  act(() => raf.run());
  expect(raf.queue.size).toBe(0);
  await act(async () => { finish(state.player); });
  expect(raf.queue.size).toBe(1);
  slot = { left: 64, top: 135, width: 250, height: 250 };
  act(() => raf.run());
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(189, 260, 250), { followLayout: true });
  expect(raf.queue.size).toBe(1);
  slot = { left: 67.5, top: 120, width: 240, height: 240 };
  await act(async () => roomMotion(false));
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(187.5, 240, 240), { followLayout: true });
  expect(raf.queue.size).toBe(0);
  expect(state.player.setContext).toHaveBeenCalledTimes(1);
});

it("does not track frames under reduced motion and cancels them on unmount", async () => {
  const raf = frames();
  let slot: Box = { left: 67.5, top: 120, width: 240, height: 240 };
  phone(() => slot);
  state.policy = { reduced: true, pageVisible: true };
  const view = render(<ScrollRoom />);
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  act(() => roomMotion(true));
  expect(raf.queue.size).toBe(0);
  slot = { left: 67.5, top: 100, width: 240, height: 240 };
  await act(async () => roomMotion(false));
  expect(state.player.setAnchor).toHaveBeenLastCalledWith(anchor(187.5, 220, 240), { followLayout: true });
  state.policy = { reduced: false, pageVisible: true };view.rerender(<ScrollRoom />);
  act(() => roomMotion(true));
  expect(raf.queue.size).toBe(1);
  view.unmount();
  expect(raf.queue.size).toBe(0);
  state.player.setAnchor.mockClear();
  await act(async () => roomMotion(false));
  expect(state.player.setAnchor).not.toHaveBeenCalled();
});

it("discards delayed feedback from a screen that has closed", async () => {
  let finish!: () => void;
  function SavingScreen() {
    const play = useHintGuideGesture();
    return <button onClick={() => { void new Promise<void>(resolve => { finish = resolve; }).then(() => play("nod")); }}>Save profile</button>;
  }
  const content = (saving: boolean) => <HintGuideProvider enabled>
    <HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} />{saving && <SavingScreen />}
  </HintGuideProvider>;
  const view = render(content(true));
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  fireEvent.click(view.getByRole("button", { name: "Save profile" }));
  await act(async () => view.rerender(content(false)));
  await act(async () => finish());
  expect(state.player.playGesture).not.toHaveBeenCalled();
});

it("discards a callback captured before navigation even when its component stays mounted", async () => {
  let finish!: () => void;
  function SavingScreen() {
    const play = useHintGuideGesture();
    return <button onClick={() => { finish = () => play("nod"); }}>Save</button>;
  }
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} /><SavingScreen /></HintGuideProvider>);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalled());
  fireEvent.click(view.getByRole("button", { name: "Save" }));
  await act(async () => navigate("/app/daily"));
  expect(state.player.cancelGestures).toHaveBeenCalled();
  act(() => finish());expect(state.player.playGesture).not.toHaveBeenCalled();
  await act(async () => navigate("/"));
  act(() => finish());expect(state.player.playGesture).not.toHaveBeenCalled();
});

it("drops feedback while the player loads without replaying it when ready", async () => {
  let finish!: (player: typeof state.player) => void;
  state.createPlayer.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  function SavingScreen() { const play = useHintGuideGesture();return <button onClick={() => play("nod")}>Save</button>; }
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={askGuideContext({ messageCount: 0, thinking: false })} /><SavingScreen /></HintGuideProvider>);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalled());
  fireEvent.click(view.getByRole("button", { name: "Save" }));
  await act(async () => finish(state.player));
  expect(state.player.playGesture).not.toHaveBeenCalled();
});

function Page({ room, loading = false }: { room?: "daily" | "history"; loading?: boolean }) {
  return <HintGuideProvider enabled>
    {loading && <div data-room-loading>Opening the room…</div>}
    {room && <HintGuideSlot context={{ room, phase: "idle", hasMessages: false, keyboardOpen: false, typing: false, audioPlaying: false }} />}
  </HintGuideProvider>;
}
const pause = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); });

function vacancyClock() {
  let now = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return async (ms: number) => { now += ms;await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
}

it.each([false, true])("keeps the existing slot throughout a slow loader, reduced=%s", async reduced => {
  state.policy = { reduced, pageVisible: true };
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const tick = vacancyClock();state.player.setContext.mockClear();
  await act(async () => { navigate("/app/readings");view.rerender(<Page loading />); });
  await tick(9000);
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  await act(async () => view.rerender(<Page room="history" />));
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "history" }));
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
});

it("applies visibility and reduced motion while the loader holds the old slot", async () => {
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const tick = vacancyClock();
  await act(async () => { navigate("/app/readings");view.rerender(<Page loading />); });
  state.policy = { reduced: true, pageVisible: false };view.rerender(<Page loading />);
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: true, visible: false });
  await tick(9000);
  state.policy = { reduced: true, pageVisible: true };view.rerender(<Page loading />);
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: true, visible: true });
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
});

it("releases the held slot when the loader finishes without a destination slot", async () => {
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const tick = vacancyClock();state.player.setContext.mockClear();
  await act(async () => { navigate("/app/login");view.rerender(<Page loading />); });
  await tick(9000);
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  // The route error/no-slot destination mounts without any slot callback.
  await act(async () => view.rerender(<Page />));
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "away" }));
});

it("cancels a removed letter delivery while holding its place for the next room", async () => {
  const target = document.createElement("div");document.body.append(target);
  const delivery = { key: "today:moon", cardBack: "/actual-back.png", done: false, target: { current: target } };
  const context = { ...askGuideContext({ messageCount: 0, thinking: false }), room: "home" as const };
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={context} delivery={delivery} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setDelivery).toHaveBeenCalledWith(expect.objectContaining({ key: "today:moon" })));
  const tick = vacancyClock();state.player.setContext.mockClear();
  await act(async () => { navigate("/app/daily");view.rerender(<HintGuideProvider enabled><div data-room-loading /></HintGuideProvider>); });
  expect(state.player.setDelivery).toHaveBeenLastCalledWith(null);
  await tick(9000);
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  expect(state.player.setDelivery).toHaveBeenLastCalledWith(null);target.remove();
});

it("does not reveal a previously offscreen companion during a loader", async () => {
  phone(() => ({ left: 20, top: -200, width: 80, height: 80 }));
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: false }));
  const tick = vacancyClock();
  await act(async () => { navigate("/app/readings");view.rerender(<Page loading />); });
  await tick(9000);
  expect(state.player.setMotionPolicy).toHaveBeenLastCalledWith({ reduced: false, visible: false });
});

it("stops observing a pending loader after the provider is unmounted", async () => {
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const tick = vacancyClock();
  await act(async () => { navigate("/app/readings");view.rerender(<Page loading />); });
  view.unmount();state.player.setContext.mockClear();state.player.setMotionPolicy.mockClear();
  await act(async () => { const node = document.createElement("div");document.body.append(node);node.remove(); });
  await tick(9000);
  expect(state.player.setContext).not.toHaveBeenCalled();
  expect(state.player.setMotionPolicy).not.toHaveBeenCalled();
  expect(state.player.destroy).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it("does not let a late loader or vacancy timer replace the last destination", async () => {
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const tick = vacancyClock();state.player.setContext.mockClear();
  await act(async () => { navigate("/app/readings");view.rerender(<Page loading />); });
  await tick(600);
  await act(async () => { navigate("/app/daily");view.rerender(<Page room="daily" />); });
  await tick(9000);
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "daily" }));
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  // No loader or vacancy timer is left; the only one pending is the quiet-minute yawn.
  expect(vi.getTimerCount()).toBe(1);
});

it("keeps Hint in place across a page change and lets it leave a page without a slot", async () => {
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "daily" })));
  // The old page's slot goes before the next page's slot arrives.
  await act(async () => { navigate("/app/readings");view.rerender(<Page />); });
  await pause(300);
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  await act(async () => view.rerender(<Page room="history" />));
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "history" }));
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  // A destination without a slot: Hint waits for it briefly, then leaves.
  await act(async () => { navigate("/app/login");view.rerender(<Page />); });
  await pause(300);
  expect(state.player.setContext).not.toHaveBeenCalledWith(expect.objectContaining({ room: "away" }));
  await pause(1000);
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "away" }));
});

it("lets Hint leave at once when its slot goes without a page change", async () => {
  const view = render(<Page room="daily" />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "daily" })));
  await act(async () => view.rerender(<Page />));
  expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "away" }));
});

it("stands Hint in the screen's corner while the row keeps its place", async () => {
  window.history.replaceState({}, "", "/app/daily");
  function Screen({ corner = true }: { corner?: boolean }) {
    const [layer, setLayer] = useState<HTMLElement | null>(null);
    const row = <div data-testid="row"><RoomCompanion /></div>;
    return <HintGuideProvider enabled>
      <span ref={setLayer} data-testid="corner" />
      {corner ? <HintCornerLayer.Provider value={layer}>{row}</HintCornerLayer.Provider> : row}
    </HintGuideProvider>;
  }
  const view = render(<Screen />);
  await waitFor(() => expect(view.getByTestId("corner").querySelector("[data-hint-guide-slot].hint-guide-corner")).toBeTruthy());
  expect(view.getByTestId("row").querySelector("[data-hint-guide-reserve]")).toBeTruthy();
  expect(view.getByTestId("row").querySelector("[data-hint-guide-slot]")).toBeNull();
  expect(view.getAllByRole("button", { name: "Hint" })).toHaveLength(1);
  await waitFor(() => expect(state.player.setContext).toHaveBeenLastCalledWith(expect.objectContaining({ room: "daily", phase: "idle" })));
  // A screen without a corner layer keeps the companion in its row, as before.
  view.unmount();
  const plain = render(<Screen corner={false} />);
  expect(plain.getByTestId("row").querySelector("[data-hint-guide-slot]")).toBeTruthy();
  expect(plain.getByTestId("corner").querySelector("[data-hint-guide-slot]")).toBeNull();
});

const idle = askGuideContext({ messageCount: 0, thinking: false });
const restFrame = (portal: null | { phase: "out" | "in"; x: number; y: number; width: number; open: number; clip: number } = null) => ({
  actor: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 }, portal,
  state: { placement: "welcome", context: { phase: "idle" }, paused: false, clock: 3, transitioning: Boolean(portal) },
  shadow: { x: 0.5, y: 0.6, width: 0.1, opacity: 1 }, letter: "delivered", delivery: null, intro: null });

it("a short tap winks; a finger held on her pets her and its release is not a second tap", async () => {
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  vi.useFakeTimers();
  const hint = view.getByRole("button", { name: "Hint" });
  fireEvent.pointerDown(hint);vi.advanceTimersByTime(PET_HOLD_MS - 50);fireEvent.pointerUp(hint);fireEvent.click(hint);
  vi.advanceTimersByTime(1000);
  expect(state.player.react).toHaveBeenCalledTimes(1);
  expect(state.player.playGesture).not.toHaveBeenCalled();
  fireEvent.pointerDown(hint);vi.advanceTimersByTime(PET_HOLD_MS);
  expect(state.player.playGesture).toHaveBeenCalledExactlyOnceWith("shy");
  fireEvent.pointerUp(hint);fireEvent.click(hint);
  expect(state.player.react).toHaveBeenCalledTimes(1);
  // A finger that slides off before the hold is over neither pets nor taps.
  fireEvent.pointerDown(hint);vi.advanceTimersByTime(200);fireEvent.pointerLeave(hint);vi.advanceTimersByTime(1000);
  expect(state.player.playGesture).toHaveBeenCalledTimes(1);
});

it("does not pet when motion is reduced", async () => {
  state.policy = { reduced: true, pageVisible: true };
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  vi.useFakeTimers();
  fireEvent.pointerDown(view.getByRole("button", { name: "Hint" }));vi.advanceTimersByTime(PET_HOLD_MS + 10);
  expect(state.player.playGesture).not.toHaveBeenCalled();
});

it("yawns once after a quiet minute on a calm screen, and a touch starts the minute again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  act(() => { vi.advanceTimersByTime(IDLE_YAWN_MS - 5000); });
  fireEvent.pointerDown(document.body);
  act(() => { vi.advanceTimersByTime(IDLE_YAWN_MS - 5000); });
  expect(state.player.playGesture).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(6000); });
  expect(state.player.playGesture).toHaveBeenCalledExactlyOnceWith("sleepy", { doze: true });
  act(() => { vi.advanceTimersByTime(IDLE_YAWN_MS * 3); });
  expect(state.player.playGesture).toHaveBeenCalledTimes(1);
});

it("does not yawn while she is thinking or listening", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(<HintGuideProvider enabled><HintGuideSlot context={askGuideContext({ messageCount: 1, thinking: true })} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  act(() => { vi.advanceTimersByTime(IDLE_YAWN_MS + 1000); });
  expect(state.player.playGesture).not.toHaveBeenCalled();
});

it("nods toward the tapped tab after a page change she stays in place for, and not when she teleports", async () => {
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  const onFrame = state.createPlayer.mock.calls[0][1].onFrame;
  act(() => onFrame(restFrame()));
  expect(state.player.acknowledge).not.toHaveBeenCalled();
  // She stands around x = 512 of 1024; the tab that was tapped is to her right.
  fireEvent.pointerDown(document.body, { clientX: 900, clientY: 700 });
  await act(async () => { navigate("/app/daily");view.rerender(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>); });
  act(() => onFrame(restFrame()));
  expect(state.player.acknowledge).not.toHaveBeenCalled();
  await new Promise(resolve => setTimeout(resolve, 180));
  act(() => { onFrame(restFrame());onFrame(restFrame()); });
  expect(state.player.acknowledge).toHaveBeenCalledExactlyOnceWith(1);
  // A page change that teleports her needs no nod on top.
  await act(async () => { navigate("/app/readings");view.rerender(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>); });
  act(() => onFrame(restFrame({ phase: "out", x: 0.5, y: 0.6, width: 0.15, open: 1, clip: 0.6 })));
  await new Promise(resolve => setTimeout(resolve, 180));
  act(() => onFrame(restFrame()));
  expect(state.player.acknowledge).toHaveBeenCalledTimes(1);
  expect(view.container.ownerDocument.querySelector(".hint-guide-portal")).toBeTruthy();
});

it("shows the portal only during a teleport, at the rim the player reports, and lifts the clip while she leaves", async () => {
  render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(state.player.setAnchor).toHaveBeenCalled());
  const onFrame = state.createPlayer.mock.calls[0][1].onFrame;
  const portal = document.querySelector<HTMLElement>(".hint-guide-portal")!, canvas = document.querySelector<HTMLCanvasElement>(".hint-guide-overlay canvas")!;
  act(() => onFrame(restFrame()));
  expect(portal.hidden).toBe(true);expect(canvas.style.clipPath).toBe("none");
  act(() => onFrame(restFrame({ phase: "out", x: 0.5, y: 0.6, width: 0.15, open: 0.8, clip: 0.6 })));
  expect(portal.hidden).toBe(false);
  expect(portal.style.left).toBe("50%");expect(portal.style.top).toBe("60%");
  expect(portal.style.getPropertyValue("--open")).toBe("0.800");
  expect(canvas.style.clipPath).toBe("inset(0 0 40% 0)");
  expect(document.querySelector<HTMLElement>(".hint-guide-overlay")!.dataset.portal).toBe("out");
  act(() => onFrame(restFrame()));
  expect(portal.hidden).toBe(true);expect(canvas.style.clipPath).toBe("none");
});

it("only loads stills in fallback mode and leaves the original UI usable if both fail", async () => {
  const view = render(<Scene />);
  await waitFor(() => expect(state.createPlayer).toHaveBeenCalledTimes(1));
  const { onFrame, assets } = state.createPlayer.mock.calls[0][1];
  expect(assets.images).toEqual({ "expression-body": "/body.png" });
  const still = document.querySelector<HTMLImageElement>(".hint-guide-actor img")!;
  act(() => onFrame({ ...restFrame(), fallback: false }));
  expect(still.hasAttribute("src")).toBe(false);
  const frame = { ...restFrame(), letter: "waiting", fallback: true };
  act(() => onFrame(frame));
  expect(still.getAttribute("src")).toBe("/rest.png");
  fireEvent.error(still);
  act(() => onFrame(frame));
  expect(still.getAttribute("src")).toBe("/empty.png");
  fireEvent.error(still);
  expect(view.getByText("Original invitation")).toBeTruthy();
});

it.each([{ reduced: true, pageVisible: true }, { reduced: false, pageVisible: false }])("suppresses tap motion with policy %j", async policy => {
  state.policy = policy;
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  fireEvent.click(view.getByRole("button", { name: "Hint" }));
  expect(state.player.react).not.toHaveBeenCalled();
});

it("cancels a long press when the guide stops accepting touches", async () => {
  const view = render(<HintGuideProvider enabled><HintGuideSlot context={idle} /></HintGuideProvider>);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  vi.useFakeTimers();
  fireEvent.pointerDown(view.getByRole("button", { name: "Hint" }));
  view.rerender(<HintGuideProvider enabled><HintGuideSlot context={idle} interactive={false} /></HintGuideProvider>);
  vi.advanceTimersByTime(PET_HOLD_MS + 1);
  expect(state.player.playGesture).not.toHaveBeenCalled();
});

it("has twelve distinct letters in each language and skips the previous letter even with a constant draw", () => {
  expect(guideNotes).toHaveLength(12);
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    expect(new Set(guideNotes.map(note => note[language].trim()).filter(Boolean)).size).toBe(12);
  }
  localStorage.setItem("hint_last_guide_note", "0");
  const random = vi.spyOn(Math, "random").mockReturnValue(0);
  let previous = nextGuideNote();
  expect(previous).toBe(guideNotes[1]);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage full"); });
  for (const value of [0, .5, .999999]) {
    random.mockReturnValue(value);
    for (let i = 0; i < 12; i++) {
      const note = nextGuideNote();
      expect(guideNotes).toContain(note);
      expect(note).not.toBe(previous);
      previous = note;
    }
  }
  localStorage.clear();
});

function TapScene({ dock = false }: { dock?: boolean }) {
  return <LanguageProvider><HintGuideProvider enabled>
    {dock ? <Link href="/app/ask"><HintGuideSlot interactive={false} className="hint-dock-slot" context={idle} />Ask</Link>
      : <HintGuideSlot context={idle} />}
  </HintGuideProvider></LanguageProvider>;
}

it.each(["en", "zh", "es", "ja", "ko"] as const)("shows a short %s letter only after five quick taps, even with reduced motion", async language => {
  localStorage.setItem("hint-language", language);
  state.policy = { reduced: true, pageVisible: true };
  const view = render(<TapScene />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const button = view.getByRole("button", { name: "Hint" });
  const status = view.getByRole("status");
  const tick = vacancyClock();
  const tap = () => { fireEvent.pointerDown(button);fireEvent.pointerUp(button);fireEvent.click(button); };
  fireEvent.pointerDown(document.body);
  await tick(60_000);
  expect(view.getByText("z").hidden).toBe(false);
  tap();
  expect(view.getByText("z").hidden).toBe(true);
  await tick(TAP_GAP_MS + 1);
  for (let i = 0; i < 4; i++) { tap();await tick(140); }
  expect(status.textContent).toBe("");
  tap();
  const first = status.textContent;
  expect(guideNotes.map(note => note[language])).toContain(first);
  for (let i = 0; i < 5; i++) { await tick(120);tap(); }
  expect(status.textContent).not.toBe(first);
  expect(guideNotes.map(note => note[language])).toContain(status.textContent);
  await tick(NOTE_MS - 1);
  expect(status.textContent).toBeTruthy();
  await tick(1);
  expect(status.textContent).toBe("");
  expect(state.player.react).not.toHaveBeenCalled();
  expect(state.player.playGesture).not.toHaveBeenCalled();
  localStorage.clear();
});

it("forgets an interrupted run and drops a letter when covered", async () => {
  const view = render(<TapScene />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const button = view.getByRole("button", { name: "Hint" });
  const tick = vacancyClock();
  for (let i = 0; i < 4; i++) fireEvent.click(button);
  fireEvent.pointerDown(document.body);
  fireEvent.click(button);
  expect(view.getByRole("status").textContent).toBe("");
  fireEvent.pointerDown(button);
  await tick(PET_HOLD_MS);
  fireEvent.pointerUp(button);
  fireEvent.click(button);
  for (let i = 0; i < 4; i++) fireEvent.click(button);
  expect(view.getByRole("status").textContent).toBe("");
  fireEvent.click(button);
  expect(view.getByRole("status").textContent).toBeTruthy();
  expect(state.player.playGesture).toHaveBeenCalledExactlyOnceWith("shy");
  state.policy = { reduced: false, pageVisible: false };
  view.rerender(<TapScene />);
  expect(view.queryByRole("status")).toBeNull();
  state.policy = { reduced: false, pageVisible: true };
  view.rerender(<TapScene />);
  expect(view.getByRole("status").textContent).toBe("");
});

it("keeps the dock as one Ask link and cancels a pending visit on a burst or a different touch", async () => {
  const view = render(<TapScene dock />);
  await waitFor(() => expect(state.player.setContext).toHaveBeenCalled());
  const tick = vacancyClock();
  const ask = view.getByRole("link", { name: "Ask" });
  const art = ask.querySelector(".hint-dock-slot")!;
  expect(ask.querySelector("button")).toBeNull();
  fireEvent.click(art);
  fireEvent.pointerDown(document.body);
  await tick(TAP_GAP_MS);
  expect(window.location.pathname).toBe("/");
  for (let i = 0; i < 5; i++) { fireEvent.click(art);await tick(110); }
  await tick(TAP_GAP_MS);
  expect(window.location.pathname).toBe("/");
  expect(view.getByRole("status").textContent).toBeTruthy();
  fireEvent.click(art);
  await tick(TAP_GAP_MS - 1);
  expect(window.location.pathname).toBe("/");
  await tick(1);
  expect(window.location.pathname).toBe("/app/ask");
  await act(async () => navigate("/"));
  fireEvent.click(ask);
  expect(window.location.pathname).toBe("/app/ask");
});
