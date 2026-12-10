// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Profile } from "@workspace/api-client-react";
import type { HintLanguage } from "../../lib/i18n";
const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD";
const prepared = vi.hoisted(() => ({ result: null as null | (() => Promise<string>) }));
vi.mock("../../lib/profilePicture", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/profilePicture")>();
  // jsdom cannot open images; the cropping itself is covered in lib/profilePicture.test.ts.
  return { ...original, prepareProfilePicture: () => prepared.result!() };
});
const feedback = vi.hoisted(() => [] as string[]);
vi.mock("../../lib/feedback", () => ({ triggerFeedback: (intent: string) => { feedback.push(intent); }, triggerHaptic: () => undefined }));
import { MeView } from "./MeView";
import { ME_COPY } from "./meCopy";

const state = vi.hoisted(() => ({
  language: "en" as HintLanguage, profile: null as Profile | null,
  storageStatus: "local" as "local" | "unsaved" | "synced",
  save: vi.fn(), deleteHistory: vi.fn(), setPreference: vi.fn(), setTheme: vi.fn(), reduced: false,
}));
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: state.language, t: (key: string) => original.TRANSLATIONS[state.language][key] ?? key }) };
});
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ profile: state.profile, saveProfile: state.save, isSaving: false, storageStatus: state.storageStatus }) }));
vi.mock("../../lib/auth", () => ({ useLocalAccount: () => null }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: state.reduced, pageVisible: true }) }));
vi.mock("../../lib/clearHistory", () => ({ deleteHistory: state.deleteHistory }));
vi.mock("../../lib/identity", () => ({ getAnonId: () => "fictional-me-owner" }));
vi.mock("../../lib/preferences", () => ({ HINT_PREFERENCES_UPDATED_EVENT: "hint:preferences-updated", useHintPreferences: () => ({ preferences: { reduceMotion: false, soundAndHaptics: false }, persistence: { preferences: "idle", theme: "idle", pendingTheme: null }, setPreference: state.setPreference }), setHintThemePreference: state.setTheme }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => <button type="button">Language selector</button> }));
vi.mock("../../components/app/LocalProfileSwitcher", () => ({ LocalProfileSwitcher: () => <details><summary>Local profiles</summary></details> }));
vi.mock("../../components/app/DeviceConnectionStatus", () => ({ DeviceConnectionStatus: () => null }));

const virgo: Profile = { anonId: "fictional-me-owner", name: "Fictional Reader", birthDate: "2001-09-17", birthTime: null, birthPlace: null, createdAt: "2026-01-01" } as Profile;
beforeEach(() => {
  state.language = "en"; state.profile = virgo; state.reduced = false;
  localStorage.removeItem("hint_profile_picture_v1:fictional-me-owner");
  prepared.result = async () => PHOTO;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const portrait = () => screen.getByTestId("button-profile-picture");
const choose = async (name = "me.jpg") => {
  await act(async () => {
    fireEvent.change(screen.getByTestId("input-profile-picture"), { target: { files: [new File(["x"], name, { type: "image/jpeg" })] } });
  });
};

it("starts as the person's Sun constellation from their birthday, and says it can change", () => {
  render(<MeView />);
  expect(portrait().getAttribute("aria-label")).toBe(ME_COPY.en.changePicture);
  expect(portrait().querySelector(".me-constellation")?.getAttribute("data-sign")).toBe("virgo");
  expect(portrait().querySelector("img")).toBeNull();
  expect(portrait().querySelector(".me-portrait-badge")).toBeTruthy();
});

it("opens the photo picker straight from the portrait", () => {
  const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
  render(<MeView />);
  fireEvent.click(portrait());
  expect(click).toHaveBeenCalledTimes(1);
  expect((screen.getByTestId("input-profile-picture") as HTMLInputElement).accept).toBe("image/*");
});

it("shows the chosen photo in place of the constellation and keeps it on this device", async () => {
  render(<MeView />);
  await choose();
  const photo = screen.getByRole("img", { name: ME_COPY.en.yourPicture }) as HTMLImageElement;
  expect(photo.src).toBe(PHOTO);
  expect(document.querySelector(".me-medallion .me-constellation")).toBeNull();
  expect(localStorage.getItem("hint_profile_picture_v1:fictional-me-owner")).toBe(PHOTO);
  expect(feedback.at(-1)).toBe("success");
  cleanup();
  render(<MeView />);
  expect(screen.getByRole("img", { name: ME_COPY.en.yourPicture })).toBeTruthy();
});

it("offers another photo or the constellation back once a photo is set", async () => {
  render(<MeView />);
  await choose();
  fireEvent.keyDown(portrait(), { key: "Enter" });
  await waitFor(() => expect(screen.getByRole("menuitem", { name: ME_COPY.en.chooseAnother })).toBeTruthy());
  fireEvent.click(screen.getByRole("menuitem", { name: ME_COPY.en.useConstellation }));
  await waitFor(() => expect(document.querySelector(".me-medallion .me-constellation")?.getAttribute("data-sign")).toBe("virgo"));
  expect(screen.queryByRole("img", { name: ME_COPY.en.yourPicture })).toBeNull();
  expect(localStorage.getItem("hint_profile_picture_v1:fictional-me-owner")).toBeNull();
});

it("explains a photo that cannot be used, and keeps the constellation", async () => {
  prepared.result = async () => { throw new Error("not an image"); };
  render(<MeView />);
  await choose("broken.heic");
  expect(screen.getByRole("alert").textContent).toBe(ME_COPY.en.pictureFailed);
  expect(feedback.at(-1)).toBe("warning");
  expect(document.querySelector(".me-medallion .me-constellation")?.getAttribute("data-sign")).toBe("virgo");
});

it("has every new line in all five languages", () => {
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    for (const key of ["changePicture", "chooseAnother", "useConstellation", "yourPicture", "pictureFailed", "pictureNotSaved"] as const) {
      expect(ME_COPY[language][key].length, `${language} ${key}`).toBeGreaterThan(1);
    }
  }
});
