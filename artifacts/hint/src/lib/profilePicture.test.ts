// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./identity", () => ({ getAnonId: () => "owner-a" }));
const { centreSquare, clearProfilePicture, readProfilePicture, saveProfilePicture, useProfilePicture } = await import("./profilePicture");

const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD";
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("keeps one picture per local profile, on this device only", () => {
  expect(readProfilePicture()).toBeNull();
  expect(saveProfilePicture(PHOTO)).toBe(true);
  expect(readProfilePicture()).toBe(PHOTO);
  expect(readProfilePicture("owner-b")).toBeNull();
  expect(localStorage.getItem("hint_profile_picture_v1:owner-a")).toBe(PHOTO);
});

it("goes back to the constellation when the picture is cleared", () => {
  saveProfilePicture(PHOTO);
  clearProfilePicture();
  expect(readProfilePicture()).toBeNull();
});

it("ignores anything stored that is not a picture", () => {
  localStorage.setItem("hint_profile_picture_v1:owner-a", "javascript:alert(1)");
  expect(readProfilePicture()).toBeNull();
});

it("says so when the device will not keep the picture", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
  expect(saveProfilePicture(PHOTO)).toBe(false);
  expect(readProfilePicture()).toBeNull();
});

it("updates Profile the moment a picture is chosen or cleared", () => {
  const { result } = renderHook(() => useProfilePicture());
  expect(result.current).toBeNull();
  act(() => { saveProfilePicture(PHOTO); });
  expect(result.current).toBe(PHOTO);
  act(() => { clearProfilePicture(); });
  expect(result.current).toBeNull();
});

it("cuts the centred square a round portrait shows", () => {
  expect(centreSquare(4032, 3024)).toEqual({ x: 504, y: 0, side: 3024 });
  expect(centreSquare(1170, 2532)).toEqual({ x: 0, y: 681, side: 1170 });
  expect(centreSquare(500, 500)).toEqual({ x: 0, y: 0, side: 500 });
});
