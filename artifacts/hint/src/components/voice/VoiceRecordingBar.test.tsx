/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MotionPolicyProvider } from "../../lib/motionPolicy";
import { VoiceRecordingBar, WAVE_MARKS, WAVE_TICK_MS } from "./VoiceRecordingBar";

const labels = { listening: "Listening", starting: "Getting the microphone ready", processing: "Turning your voice into text", cancel: "Cancel voice input", confirm: "Use these words" };
let emit: (level: number) => void;
const subscribe = (listener: (level: number) => void) => { emit = listener; return () => { emit = () => undefined; }; };
const heights = () => [...document.querySelectorAll<HTMLElement>("[data-voice-mark]")].map(mark => mark.style.height);

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("starts as a row of dots and names what it is doing", () => {
  render(<VoiceRecordingBar status="listening" subscribeLevel={subscribe} onCancel={vi.fn()} onConfirm={vi.fn()} labels={labels} />);
  expect(screen.getByRole("img", { name: "Listening" })).toBeTruthy();
  expect(heights()).toHaveLength(WAVE_MARKS);
  expect(new Set(heights())).toEqual(new Set(["3px"]));
});

it("keeps voice actions available without animating levels under Reduce Motion", () => {
  const levels = vi.fn(() => () => {});
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  try {
    render(<MotionPolicyProvider><VoiceRecordingBar status="listening" subscribeLevel={levels}
      onCancel={vi.fn()} onConfirm={vi.fn()} labels={labels} /></MotionPolicyProvider>);
    expect(screen.getByRole("img", { name: labels.listening })).toBeTruthy();
    expect(screen.getByRole("button", { name: labels.confirm }).matches(":disabled")).toBe(false);
    expect(levels).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("grows a bar at the right edge when a voice arrives and slides it left", () => {
  render(<VoiceRecordingBar status="listening" subscribeLevel={subscribe} onCancel={vi.fn()} onConfirm={vi.fn()} labels={labels} />);
  act(() => { emit(0.9); vi.advanceTimersByTime(WAVE_TICK_MS); });
  const first = heights();
  expect(Number.parseInt(first.at(-1)!, 10)).toBeGreaterThan(12);
  expect(first.at(-2)).toBe("3px");
  act(() => { emit(0.02); vi.advanceTimersByTime(WAVE_TICK_MS); });
  const second = heights();
  expect(second.at(-1)).toBe("3px");
  expect(second.at(-2)).toBe(first.at(-1));
});

it("holds the last level between samples instead of flickering to a dot", () => {
  render(<VoiceRecordingBar status="listening" subscribeLevel={subscribe} onCancel={vi.fn()} onConfirm={vi.fn()} labels={labels} />);
  act(() => { emit(0.9); vi.advanceTimersByTime(WAVE_TICK_MS); });
  act(() => vi.advanceTimersByTime(WAVE_TICK_MS));
  expect(Number.parseInt(heights().at(-1)!, 10)).toBeGreaterThan(8);
  act(() => vi.advanceTimersByTime(WAVE_TICK_MS * 12));
  expect(heights().at(-1)).toBe("3px");
});

it("does not move while the microphone is starting or the words are being finished", () => {
  const view = render(<VoiceRecordingBar status="starting" subscribeLevel={subscribe} onCancel={vi.fn()} onConfirm={vi.fn()} labels={labels} />);
  act(() => { emit(0.9); vi.advanceTimersByTime(WAVE_TICK_MS * 3); });
  expect(new Set(heights())).toEqual(new Set(["3px"]));
  expect(screen.getByRole("img", { name: labels.starting })).toBeTruthy();
  view.rerender(<VoiceRecordingBar status="processing" subscribeLevel={subscribe} onCancel={vi.fn()} onConfirm={vi.fn()} labels={labels} />);
  expect(screen.getByRole("img", { name: labels.processing })).toBeTruthy();
  expect((screen.getByRole("button", { name: labels.confirm }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: labels.cancel }) as HTMLButtonElement).disabled).toBe(false);
});

it("Cancel and Confirm are separate labelled buttons", () => {
  const onCancel = vi.fn(), onConfirm = vi.fn();
  render(<VoiceRecordingBar status="listening" subscribeLevel={subscribe} onCancel={onCancel} onConfirm={onConfirm} labels={labels} />);
  fireEvent.click(screen.getByRole("button", { name: labels.cancel }));
  fireEvent.click(screen.getByRole("button", { name: labels.confirm }));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});
