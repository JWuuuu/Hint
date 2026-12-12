import { afterEach, beforeEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("./api", () => ({ apiFetch: api.fetch, apiUrl: (path: string) => path }));
import { startRecordedSpeech } from "./recordedSpeech";

const trackStop = vi.fn();
const microphone = vi.fn();
let recording: Recorder;
class Recorder {
  static isTypeSupported = (type: string) => type === "audio/webm;codecs=opus";
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { recording = this; }
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    queueMicrotask(() => { this.ondataavailable?.({ data: new Blob(["recorded audio"]) }); this.onstop?.(); });
  }
}
const callbacks = () => ({ language: "en-US", onStart: vi.fn(), onProcessing: vi.fn(), onTranscript: vi.fn(), onError: vi.fn(), onEnd: vi.fn() });
function meter() {
  const sound = { rms: 0 };
  vi.stubGlobal("window", { AudioContext: class {
    state = "running";
    createAnalyser() { return { fftSize: 2048, getFloatTimeDomainData: (samples: Float32Array) => samples.fill(sound.rms) }; }
    createMediaStreamSource() { return { connect: vi.fn() }; }
    async resume() {}
    async close() {}
  } });
  return sound;
}
beforeEach(() => {
  vi.useFakeTimers(); trackStop.mockClear(); api.fetch.mockReset(); microphone.mockReset();
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: microphone } });
  vi.stubGlobal("MediaRecorder", Recorder);
  vi.stubGlobal("AudioContext", undefined);
  microphone.mockResolvedValue({ getTracks: () => [{ stop: trackStop }] });
  api.fetch.mockImplementation(async (_path: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { text: "An actual transcript" } : { available: true }), { status: 200 }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("does not request microphone permission after cancellation during the capability body", async () => {
  let resolve!: (value: unknown) => void;
  const json = vi.fn(() => new Promise(done => { resolve = done; }));
  api.fetch.mockResolvedValueOnce({ ok: true, json });
  const options = callbacks(), controller = new AbortController();
  const pending = startRecordedSpeech({ ...options, signal: controller.signal });
  await vi.waitFor(() => expect(json).toHaveBeenCalledOnce());
  controller.abort();
  resolve({ available: true });
  await pending;
  expect(microphone).not.toHaveBeenCalled();
  expect(options.onEnd).toHaveBeenCalledOnce();
  expect(options.onError).not.toHaveBeenCalled();
});

it("times out a stalled capability body without opening the microphone later", async () => {
  let resolve!: (value: unknown) => void;
  const json = vi.fn(() => new Promise(done => { resolve = done; }));
  api.fetch.mockResolvedValueOnce({ ok: true, json });
  const options = callbacks(), pending = startRecordedSpeech(options);
  await vi.waitFor(() => expect(json).toHaveBeenCalledOnce());
  await vi.advanceTimersByTimeAsync(8000);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("backend");
  resolve({ available: true });
  await pending;
  expect(microphone).not.toHaveBeenCalled();
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it("settles a stop whose recorder never sends its final event", async () => {
  const options = callbacks(), session = await startRecordedSpeech(options);
  recording.stop = () => { recording.state = "inactive"; };
  const settled = vi.fn();
  void session.stop().then(settled);
  await vi.advanceTimersByTimeAsync(2500);
  expect(settled).toHaveBeenCalledOnce();
  expect(trackStop).toHaveBeenCalled();
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("failed");
  expect(options.onEnd).toHaveBeenCalledOnce();
  expect(api.fetch).toHaveBeenCalledTimes(1);
});

it.each(["stop", "cancel"] as const)("releases the microphone when recorder.%s throws", async (action) => {
  const options = callbacks(), session = await startRecordedSpeech(options);
  recording.stop = () => { throw new DOMException("Recorder interrupted", "InvalidStateError"); };
  await expect(session[action]()).resolves.toBeUndefined();
  expect(trackStop).toHaveBeenCalled();
  expect(options.onEnd).toHaveBeenCalledOnce();
  expect(options.onTranscript).not.toHaveBeenCalled();
  if (action === "stop") expect(options.onError).toHaveBeenCalledExactlyOnceWith("failed");
  else expect(options.onError).not.toHaveBeenCalled();
});

it("stops the microphone before uploading, keeps the final audio chunk, and delivers one transcript", async () => {
  const options = callbacks();
  const session = await startRecordedSpeech(options);
  expect(options.onStart).toHaveBeenCalledOnce();
  const pending = session.stop();
  expect(trackStop).toHaveBeenCalled();
  await pending;
  expect(api.fetch).toHaveBeenCalledTimes(2);
  const [path, init] = api.fetch.mock.calls[1];
  expect(path).toBe("/api/speech/transcription?language=en");
  expect(await init.body.text()).toBe("recorded audio");
  expect(options.onTranscript).toHaveBeenCalledExactlyOnceWith("An actual transcript");
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it("cancels without uploading or returning a transcript", async () => {
  const options = callbacks();
  const session = await startRecordedSpeech(options);
  await session.cancel(); await Promise.resolve();
  expect(trackStop).toHaveBeenCalled();
  expect(api.fetch).toHaveBeenCalledTimes(1);
  expect(options.onTranscript).not.toHaveBeenCalled();
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it("does not open the microphone when the backend is not configured", async () => {
  api.fetch.mockResolvedValue(new Response(JSON.stringify({ available: false })));
  const options = callbacks(); await startRecordedSpeech(options);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("backend");
  expect(microphone).not.toHaveBeenCalled();
});

it("releases permission granted after the user has cancelled", async () => {
  let resolve!: (stream: unknown) => void;
  microphone.mockReturnValue(new Promise(done => { resolve = done; }));
  const options = callbacks(), controller = new AbortController();
  const pending = startRecordedSpeech({ ...options, signal: controller.signal });
  await vi.waitFor(() => expect(microphone).toHaveBeenCalled());
  controller.abort();
  resolve({ getTracks: () => [{ stop: trackStop }] }); await pending;
  expect(trackStop).toHaveBeenCalledOnce();
  expect(options.onStart).not.toHaveBeenCalled();
  expect(options.onEnd).toHaveBeenCalledOnce();
  expect(options.onError).not.toHaveBeenCalled();
});

it("aborts an in-flight transcription and ignores a late reply", async () => {
  let resolve!: (response: Response) => void;
  const options = callbacks(), session = await startRecordedSpeech(options);
  api.fetch.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const pending = session.stop();
  await vi.waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(2));
  await session.cancel();
  expect(api.fetch.mock.calls[1][1].signal.aborted).toBe(true);
  resolve(new Response(JSON.stringify({ text: "Too late" }))); await pending;
  expect(options.onTranscript).not.toHaveBeenCalled();
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it("reports microphone permission errors separately from service failures", async () => {
  microphone.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
  const options = callbacks(); await startRecordedSpeech(options);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("permission");
});

it.each([false, true])("rejects oversized recordings without uploading audio (keepListening=%s)", async keepListening => {
  const options = callbacks(); await startRecordedSpeech({ ...options, keepListening });
  recording.ondataavailable?.({ data: new Blob([new Uint8Array(4 * 1024 * 1024 + 1)]) });
  expect(api.fetch).toHaveBeenCalledTimes(1);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("failed");
  expect(trackStop).toHaveBeenCalled();
});

it.each([
  [429, {}, "limit"], [413, {}, "failed"], [415, { code: "UNSUPPORTED_AUDIO" }, "unavailable"],
  [400, { code: "EMPTY_AUDIO" }, "no-speech"], [400, { code: "UNSUPPORTED_LANGUAGE" }, "failed"],
  [502, { code: "PROVIDER_UNAVAILABLE" }, "backend"], [503, { code: "SPEECH_UNAVAILABLE" }, "backend"],
])("maps a %s transcription reply to one shared voice error", async (status, body, reason) => {
  const options = callbacks(), session = await startRecordedSpeech(options);
  api.fetch.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  await session.stop();
  expect(options.onError).toHaveBeenCalledExactlyOnceWith(reason);
  expect(options.onTranscript).not.toHaveBeenCalled(); expect(options.onEnd).toHaveBeenCalledOnce();
});

it("treats an empty transcript as no speech", async () => {
  const options = callbacks(), session = await startRecordedSpeech(options);
  api.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ text: "  " })));
  await session.stop();
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("no-speech"); expect(options.onTranscript).not.toHaveBeenCalled();
});

it("does not upload an empty recording", async () => {
  const options = callbacks(), session = await startRecordedSpeech(options);
  recording.stop = function (this: Recorder) { this.state = "inactive"; queueMicrotask(() => this.onstop?.()); };
  await session.stop();
  expect(api.fetch).toHaveBeenCalledTimes(1);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("no-speech"); expect(options.onEnd).toHaveBeenCalledOnce();
});

it("sends the base language of the caller's locale with the recorder MIME type", async () => {
  const options = { ...callbacks(), language: "zh-CN" }, session = await startRecordedSpeech(options);
  await session.stop();
  const [path, init] = api.fetch.mock.calls[1];
  expect(path).toBe("/api/speech/transcription?language=zh");
  expect(init.headers).toEqual({ "Content-Type": "audio/webm;codecs=opus" });
});

it("still records when the platform cannot answer MIME support queries", async () => {
  vi.stubGlobal("MediaRecorder", class extends Recorder { static isTypeSupported = () => { throw new Error("unsupported"); }; });
  const options = callbacks(); await startRecordedSpeech(options);
  expect(options.onStart).toHaveBeenCalledOnce(); expect(options.onError).not.toHaveBeenCalled();
});

it.each([["PermissionDeniedError", "permission"], ["NotFoundError", "micMissing"], ["TrackStartError", "micMissing"]])("maps %s from getUserMedia", async (name, reason) => {
  microphone.mockRejectedValue(new DOMException("No microphone", name));
  const options = callbacks(); await startRecordedSpeech(options);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith(reason); expect(options.onEnd).toHaveBeenCalledOnce();
});

it("reports a failed upload as a network error and ignores a later stop", async () => {
  const options = callbacks(), session = await startRecordedSpeech(options);
  api.fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await session.stop(); await session.stop();
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("network"); expect(options.onEnd).toHaveBeenCalledOnce();
});

it.each([false, true])("caps recording time even when silence detection is unavailable (keepListening=%s)", async keepListening => {
  const options = callbacks(); await startRecordedSpeech({ ...options, keepListening });
  await vi.advanceTimersByTimeAsync((keepListening ? 300_000 : 45_000) - 1);
  expect(recording.state).toBe("recording");
  expect(options.onEnd).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(options.onTranscript).toHaveBeenCalledOnce();
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it.each([false, true])("allows the mode's initial quiet period (keepListening=%s)", async keepListening => {
  meter();
  const options = callbacks(); await startRecordedSpeech({ ...options, keepListening });
  const limit = keepListening ? 60_000 : 12_100;
  await vi.advanceTimersByTimeAsync(limit - 1);
  expect(recording.state).toBe("recording");
  expect(options.onError).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(options.onError).toHaveBeenCalledExactlyOnceWith("no-speech");
  expect(options.onEnd).toHaveBeenCalledOnce();
  expect(api.fetch).toHaveBeenCalledTimes(1);
});

it.each([false, true])("ends after the mode's quiet period following speech (keepListening=%s)", async keepListening => {
  const sound = meter(); sound.rms = 0.1;
  const options = callbacks(); await startRecordedSpeech({ ...options, keepListening });
  await vi.advanceTimersByTimeAsync(5000);
  sound.rms = 0;
  await vi.advanceTimersByTimeAsync((keepListening ? 60_000 : 1600) - 1);
  expect(recording.state).toBe("recording");
  expect(options.onEnd).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(options.onError).not.toHaveBeenCalled();
  expect(options.onTranscript).toHaveBeenCalledExactlyOnceWith("An actual transcript");
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it("caps continuous speech at five minutes when keepListening is on", async () => {
  const sound = meter(); sound.rms = 0.1;
  const options = callbacks(); await startRecordedSpeech({ ...options, keepListening: true });
  await vi.advanceTimersByTimeAsync(300_000 - 1);
  expect(recording.state).toBe("recording");
  await vi.advanceTimersByTimeAsync(1);
  expect(options.onError).not.toHaveBeenCalled();
  expect(options.onTranscript).toHaveBeenCalledExactlyOnceWith("An actual transcript");
  expect(options.onEnd).toHaveBeenCalledOnce();
});

it("delivers Chinese exactly as the service returned it, with other-language words and names intact", async () => {
  const spoken = "我想问 Mercury retrograde 对蕭雅的影响";
  const options = { ...callbacks(), language: "zh-CN" }, session = await startRecordedSpeech(options);
  api.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ text: ` ${spoken} ` })));
  await session.stop();
  expect(api.fetch.mock.calls[1][0]).toBe("/api/speech/transcription?language=zh");
  expect(options.onTranscript).toHaveBeenCalledExactlyOnceWith(spoken);
});

it("retries after a failed upload with a clean recording and only the new words", async () => {
  const first = { ...callbacks(), language: "zh-CN" }, failed = await startRecordedSpeech(first);
  api.fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await failed.stop();
  expect(first.onError).toHaveBeenCalledExactlyOnceWith("network"); expect(first.onEnd).toHaveBeenCalledOnce();
  const retry = { ...callbacks(), language: "zh-CN" }, session = await startRecordedSpeech(retry);
  api.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ text: "今天的天空很蓝。" })));
  await session.stop();
  expect(retry.onTranscript).toHaveBeenCalledExactlyOnceWith("今天的天空很蓝。"); expect(retry.onError).not.toHaveBeenCalled();
  expect(first.onTranscript).not.toHaveBeenCalled(); expect(first.onEnd).toHaveBeenCalledOnce();
});

it("drops a Chinese transcript that arrives after the person cancelled", async () => {
  let resolve!: (response: Response) => void;
  const options = { ...callbacks(), language: "zh-CN" }, session = await startRecordedSpeech(options);
  api.fetch.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const pending = session.stop();
  await vi.waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(2));
  await session.cancel();
  resolve(new Response(JSON.stringify({ text: "今天的天空很蓝。" }))); await pending;
  expect(options.onTranscript).not.toHaveBeenCalled(); expect(options.onError).not.toHaveBeenCalled();
});

it("waits through a brief pause and transcribes a conversational recording once", async () => {
  const sound = meter();
  const options = callbacks();
  await startRecordedSpeech({ ...options, keepListening: true, conversation: true });
  sound.rms = 0.1;
  await vi.advanceTimersByTimeAsync(500);
  sound.rms = 0;
  await vi.advanceTimersByTimeAsync(2_500);
  expect(recording.state).toBe("recording");
  sound.rms = 0.1;
  await vi.advanceTimersByTimeAsync(500);
  sound.rms = 0;
  await vi.advanceTimersByTimeAsync(3_000);
  expect(options.onTranscript).toHaveBeenCalledExactlyOnceWith("An actual transcript");
  expect(options.onEnd).toHaveBeenCalledOnce();
});
