// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HintSpeechOptions } from "../../../../lib/speechRecognition";

const speech = vi.hoisted(() => ({ start: vi.fn(), language: "en" as "en" | "zh" }));
vi.mock("../../../../lib/speechRecognition", () => ({ startHintSpeechRecognition: speech.start }));
vi.mock("../../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("../../../../lib/i18n", () => ({ useLanguage: () => ({ t: (key: string) => key, language: speech.language }) }));
import { FollowUpInput } from "./FollowUpInput";

let heard: HintSpeechOptions;
const onSend = vi.fn();
/** The Ask room's wiring: the draft lives outside the composer, which only edits it. */
function Composer({ initial = "" }: { initial?: string }) {
  const [draft, setDraft] = useState(initial);
  return <FollowUpInput value={draft} onValueChange={setDraft} onSend={onSend} isThinking={false} />;
}
const field = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const microphone = () => screen.getByRole("button", { name: /tarot\.voice\.(start|stop)/ });
const dictate = async (words: string) => {
  await act(async () => { fireEvent.click(microphone()); });
  act(() => { heard.onStart?.(); heard.onTranscript(words); heard.onEnd(); });
};
beforeEach(() => {
  speech.language = "en"; onSend.mockClear();
  speech.start.mockReset().mockImplementation(async (options: HintSpeechOptions) => {
    heard = options;
    return { stop: vi.fn(async () => undefined), cancel: vi.fn(async () => undefined) };
  });
});
afterEach(() => { cleanup(); });

it("puts a misheard sentence in the editable draft, unsent, so the person can correct it before sending", async () => {
  render(<Composer />);
  await dictate("A bluebird rests beside the quiet lake.");
  expect(field().value).toBe("A bluebird rests beside the quiet lake.");
  expect(onSend).not.toHaveBeenCalled(); expect(field().readOnly).toBe(false);
  fireEvent.change(field(), { target: { value: "The blue bird rests beside the quiet lake." } });
  fireEvent.click(screen.getByRole("button", { name: "common.send" }));
  expect(onSend).toHaveBeenCalledExactlyOnceWith("The blue bird rests beside the quiet lake.");
});

it("requests Simplified Chinese and leaves the person's own typing, names and English terms as written", async () => {
  speech.language = "zh";
  const typed = "給蕭雅：Mercury retrograde 的事，";
  render(<Composer initial={typed} />);
  await dictate("今天的天空很蓝。");
  expect(heard.language).toBe("zh-CN");
  expect(field().value).toBe(`${typed} 今天的天空很蓝。`);
  expect(onSend).not.toHaveBeenCalled();
});

it("shows the live voice bar in place of the field while listening; Confirm keeps the words, unsent", async () => {
  render(<Composer initial="关于今天：" />);
  await act(async () => { fireEvent.click(microphone()); });
  act(() => { heard.onStart?.(); heard.onTranscript("我该"); });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByRole("img", { name: "tarot.flow.question.voiceListening" })).toBeTruthy();
  expect(screen.getByText("关于今天： 我该")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "common.send" })).toBeNull();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "tarot.voice.confirm" })); });
  act(() => { heard.onTranscript("晚到的话"); heard.onEnd(); });
  expect(field().value).toBe("关于今天： 我该"); expect(field().readOnly).toBe(false);
  expect(heard.signal?.aborted).toBe(true); expect(onSend).not.toHaveBeenCalled();
});

it("Cancel throws the spoken words away and gives the draft back as it was", async () => {
  render(<Composer initial="关于今天：" />);
  await act(async () => { fireEvent.click(microphone()); });
  act(() => { heard.onStart?.(); heard.onTranscript("说错了"); });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "tarot.voice.cancel" })); });
  act(() => { heard.onTranscript("晚到的话"); heard.onEnd(); });
  expect(field().value).toBe("关于今天：");
  expect(heard.signal?.aborted).toBe(true); expect(onSend).not.toHaveBeenCalled();
});

it("announces a failure, keeps the corrected draft, and a retry adds only the new words", async () => {
  render(<Composer />);
  await dictate("A bluebird rests beside the quiet lake.");
  fireEvent.change(field(), { target: { value: "The blue bird rests beside the quiet lake." } });
  await act(async () => { fireEvent.click(microphone()); });
  act(() => { heard.onStart?.(); heard.onError("network"); });
  expect(screen.getByRole("alert").textContent).toBe("tarot.voice.network");
  expect(field().value).toBe("The blue bird rests beside the quiet lake.");
  await dictate("What does it mean?");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(field().value).toBe("The blue bird rests beside the quiet lake. What does it mean?");
  expect(onSend).not.toHaveBeenCalled();
});

it("offers the spoken conversation where Send would be while the box is empty, and Send once there are words", () => {
  const open = vi.fn();
  function Room() {
    const [draft, setDraft] = useState("");
    return <FollowUpInput value={draft} onValueChange={setDraft} onSend={onSend} isThinking={false} onOpenVoiceConversation={open} />;
  }
  render(<Room />);
  expect(screen.queryByRole("button", { name: "common.send" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.open" }));
  expect(open).toHaveBeenCalledTimes(1);
  fireEvent.change(field(), { target: { value: "A typed question" } });
  expect(screen.queryByRole("button", { name: "tarot.chatVoice.open" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "common.send" }));
  expect(onSend).toHaveBeenCalledExactlyOnceWith("A typed question");
});

it("keeps plain Send for rooms that have no spoken conversation", () => {
  render(<Composer />);
  expect(screen.queryByRole("button", { name: "tarot.chatVoice.open" })).toBeNull();
  expect(screen.getByRole("button", { name: "common.send" })).toBeTruthy();
});

it("keeps Enter for the keyboard while composing Chinese, then sends once", () => {
  render(<Composer initial="明天" />);
  fireEvent.keyDown(field(), { key: "Enter", isComposing: true });
  fireEvent.keyDown(field(), { key: "Enter", keyCode: 229 });
  expect(onSend).not.toHaveBeenCalled();
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(onSend).toHaveBeenCalledExactlyOnceWith("明天");
});
