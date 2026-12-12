// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeviceRecovery } from "./DeviceRecovery";
import { checkRecoveryCode, RecoveryError, recoverReader, saveRecoveryCode } from "../../lib/deviceRecovery";
vi.mock("../../lib/i18n", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("../../lib/deviceRecovery", async importOriginal => ({
  ...await importOriginal<typeof import("../../lib/deviceRecovery")>(),
  checkRecoveryCode: vi.fn(async () => false), recoverReader: vi.fn(), saveRecoveryCode: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("only activates after backup confirmation and clears the displayed code", async () => {
  render(<DeviceRecovery transfer={false} />);
  fireEvent.click(await screen.findByText("Create a recovery code"));
  const code = document.querySelector("code")!.textContent!;
  const activate = screen.getByText("Activate code");
  expect(activate).toHaveProperty("disabled", true);
  expect(saveRecoveryCode).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(activate);
  await screen.findByText("Code activated");
  expect(saveRecoveryCode).toHaveBeenCalledWith(code);
  expect(screen.queryByText(code)).toBeNull();
});

it.each([
  ["uncertain", /Keep both codes/],
  ["full", /Keep your previous code/],
] as const)("retains both codes without repeating the request when recovery is %s", async (reason, message) => {
  vi.mocked(recoverReader).mockRejectedValueOnce(new RecoveryError(reason));
  render(<DeviceRecovery transfer />);
  fireEvent.click(screen.getByText("Move to this phone"));
  const next = document.querySelector("code")!.textContent!;
  const field = screen.getByLabelText("Previous recovery code");
  fireEvent.change(field, { target: { value: "A".repeat(32) } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Move my data"));
  await screen.findByText(message);
  expect(recoverReader).toHaveBeenCalledOnce();
  expect(field).toHaveProperty("value", "A".repeat(32));
  expect(screen.getByText(next)).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  expect(screen.queryByText(next)).toBeNull();
});

it("never presents a failed check as an unprotected account and offers replacement only after confirmation", async () => {
  vi.mocked(checkRecoveryCode).mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce(true);
  render(<DeviceRecovery transfer={false} />);
  fireEvent.click(await screen.findByText("Check again"));
  await screen.findByText("Recovery code active");
  fireEvent.click(screen.getByText("Replace recovery code"));
  expect(screen.queryByText("Create a recovery code")).toBeNull();
  expect(saveRecoveryCode).not.toHaveBeenCalled();
  expect(screen.getByText("Activate code")).toHaveProperty("disabled", true);
});

it("keeps the same saved code after a lost activation response and only retries on request", async () => {
  vi.mocked(saveRecoveryCode).mockRejectedValueOnce(Error("timeout")).mockResolvedValueOnce(undefined);
  render(<DeviceRecovery transfer={false} />);
  fireEvent.click(await screen.findByText("Create a recovery code"));
  fireEvent.click(screen.getByRole("checkbox"));
  const code = document.querySelector("code")!.textContent;
  fireEvent.click(screen.getByText("Activate code"));
  await screen.findByText(/Keep both codes until activation/);
  expect(saveRecoveryCode).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Activate code"));
  await screen.findByText("Recovery code active");
  expect(vi.mocked(saveRecoveryCode).mock.calls).toEqual([[code], [code]]);
});

it("requires another saved replacement before retrying an uncertain transfer with the new code", async () => {
  vi.mocked(recoverReader).mockRejectedValueOnce(new RecoveryError("uncertain"));
  render(<DeviceRecovery transfer />);
  fireEvent.click(screen.getByText("Move to this phone"));
  const next = document.querySelector("code")!.textContent!;
  fireEvent.change(screen.getByLabelText("Previous recovery code"), { target: { value: "a".repeat(32) } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Move my data"));
  fireEvent.click(await screen.findByText("Try with the new code"));
  expect(screen.getByLabelText("Previous recovery code")).toHaveProperty("value", next);
  expect(document.querySelector("code")!.textContent).not.toBe(next);
  expect(screen.getByText("Move my data")).toHaveProperty("disabled", true);
  expect(recoverReader).toHaveBeenCalledOnce();
});

it("explains why the replacement code cannot be pasted as the previous one", async () => {
  render(<DeviceRecovery transfer />);
  fireEvent.click(screen.getByText("Move to this phone"));
  const field = screen.getByLabelText("Previous recovery code");
  fireEvent.change(field, { target: { value: document.querySelector("code")!.textContent } });
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("alert").textContent).toContain("cannot be used");
  expect(screen.getByText("Move my data")).toHaveProperty("disabled", true);
  expect(recoverReader).not.toHaveBeenCalled();
});

it("explains a previous interruption before submission and distinguishes a blocked save from a lost reply", async () => {
  const recovery = await import("../../lib/deviceRecovery");
  const pending = vi.spyOn(recovery, "hasInterruptedTransfer").mockReturnValue(true);
  try {
    vi.mocked(recoverReader).mockRejectedValueOnce(new RecoveryError("storage"));
    render(<DeviceRecovery transfer />);
    fireEvent.click(screen.getByText("Move to this phone"));
    expect(screen.getByText(/replacement code you saved then/)).toBeTruthy();
    expect(recoverReader).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Previous recovery code"), { target: { value: "a".repeat(32) } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByText("Move my data"));
    await screen.findByText(/No code was sent/);
    expect(screen.queryByText("Try with the new code")).toBeNull();
  } finally { pending.mockRestore(); }
});
