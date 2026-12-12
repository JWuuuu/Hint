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
  owner: "fictional-me-owner",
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
vi.mock("../../lib/identity", () => ({ getAnonId: () => state.owner }));
vi.mock("../../lib/preferences", () => ({ HINT_PREFERENCES_UPDATED_EVENT: "hint:preferences-updated", useHintPreferences: () => ({ preferences: { reduceMotion: false, soundAndHaptics: false }, persistence: { preferences: "idle", theme: "idle", pendingTheme: null }, setPreference: state.setPreference }), setHintThemePreference: state.setTheme }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => <button type="button">Language selector</button> }));
vi.mock("../../components/app/LocalProfileSwitcher", () => ({ LocalProfileSwitcher: () => <details><summary>Local profiles</summary></details> }));
vi.mock("../../components/app/DeviceConnectionStatus", () => ({ DeviceConnectionStatus: () => null }));

const virgo: Profile = { anonId: "fictional-me-owner", name: "Fictional Reader", birthDate: "2001-09-17", birthTime: null, birthPlace: null, createdAt: "2026-01-01" } as Profile;
beforeEach(() => {
  state.language = "en"; state.profile = virgo; state.reduced = false;
  state.owner = virgo.anonId;
  state.save.mockReset();
  feedback.length = 0;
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

it("keeps the latest photo when an earlier choice finishes processing last", async () => {
  let finish!: (picture: string) => void;
  prepared.result = () => new Promise(resolve => { finish = resolve; });
  render(<MeView />);
  await choose("first.jpg");
  prepared.result = async () => PHOTO;
  await choose("second.jpg");
  await act(async () => finish(PHOTO + "AAAA"));
  expect(portrait().querySelector("img")?.src).toBe(PHOTO);
  expect(localStorage.getItem("hint_profile_picture_v1:fictional-me-owner")).toBe(PHOTO);
  expect(feedback).toEqual(["success"]);
});

it("ignores a pending replacement after switching back to the constellation", async () => {
  render(<MeView />);
  await choose();
  let fail!: (error: Error) => void;
  prepared.result = () => new Promise((_, reject) => { fail = reject; });
  await choose("broken.heic");
  fireEvent.keyDown(portrait(), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: ME_COPY.en.useConstellation }));
  await act(async () => fail(new Error("not an image")));
  expect(portrait().querySelector(".me-constellation")?.getAttribute("data-sign")).toBe("virgo");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(feedback).not.toContain("warning");
});

it("does not save a pending photo to a different local profile", async () => {
  let finish!: (picture: string) => void;
  prepared.result = () => new Promise(resolve => { finish = resolve; });
  render(<MeView />);
  await choose();
  state.owner = "other-reader";
  await act(async () => finish(PHOTO));
  expect(localStorage.getItem("hint_profile_picture_v1:other-reader")).toBeNull();
  expect(feedback).toEqual([]);
});

it("keeps a changed birthday after a failed save and restores the updated sign behind the photo on retry", async () => {
  state.save.mockRejectedValueOnce(new Error("Storage full")).mockImplementationOnce(async input => {
    state.profile = { ...virgo, ...input };
  });
  render(<MeView />);
  await choose();
  fireEvent.click(screen.getByTestId("button-edit-profile"));
  const date = screen.getByTestId("input-birthdate") as HTMLInputElement;
  expect(date.value).toBe(virgo.birthDate);
  fireEvent.change(date, { target: { value: "2001-08-17" } });
  fireEvent.click(screen.getByTestId("button-save-profile"));
  expect(await screen.findByRole("alert")).toBe(document.activeElement);
  expect(date.value).toBe("2001-08-17");
  fireEvent.click(screen.getByTestId("button-save-profile"));
  expect(await screen.findByTestId("button-edit-profile")).toBe(document.activeElement);
  expect(portrait().querySelector("img")?.src).toBe(PHOTO);
  expect(document.querySelector(".me-sky")?.getAttribute("data-sign")).toBe("leo");
  fireEvent.keyDown(portrait(), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: ME_COPY.en.useConstellation }));
  expect(portrait().querySelector(".me-constellation")?.getAttribute("data-sign")).toBe("leo");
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
    for (const key of ["changePicture", "chooseAnother", "useConstellation", "yourPicture", "pictureFailed", "pictureNotSaved", "pictureNotRemoved"] as const) {
      expect(ME_COPY[language][key].length, `${language} ${key}`).toBeGreaterThan(1);
    }
  }
});

it("reports a photo that the device did not remove and allows a retry", async () => {
  render(<MeView />);
  await choose();
  const remove = Storage.prototype.removeItem;
  const blocked = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key) {
    if (!key.startsWith("hint_profile_picture_v1:")) remove.call(this, key);
  });
  async function restore() {
    fireEvent.keyDown(portrait(), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: ME_COPY.en.useConstellation }));
  }
  await restore();
  expect(screen.getByRole("alert").textContent).toBe(ME_COPY.en.pictureNotRemoved);
  expect(portrait().querySelector("img")?.src).toBe(PHOTO);
  expect(feedback.at(-1)).toBe("warning");
  blocked.mockRestore();
  await restore();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(portrait().querySelector("img")).toBeNull();
});
