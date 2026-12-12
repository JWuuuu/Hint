# b8 mascot idle

Branch `job/b8-mascot-idle-1212` in `hint-b8-mascot-idle` starts at candidate `05dcee1`. Commit `58cd3d3` contains the behavior, translations and tests. The following commit adds this handoff. Local only, ready for review by Scan App Features.

## Behavior

On a calm, visible screen, a touch or key resets a 60 second timer. Hint yawns once, then holds the existing closed-eye pose with a small z. The player stops requesting frames. The next touch anywhere starts one 1.25 second stretch. Leaving a room, starting delivery or receiving real feedback can take priority. Reduce Motion keeps a static z and the text, with no yawn, stretch or wink.

Five taps with gaps under 350 ms show a letter for four seconds. Each of the 12 letters has English, Simplified Chinese, Spanish, Japanese and Korean text. Only the last index is saved locally. If storage is unavailable, the previous pick is remembered for this visit. The dock still has one Ask link. A tap directly on Hint waits 350 ms for another tap. A burst stays on the screen. The label and direct link activation still open Ask immediately.

Only the mascot code, styles and tests changed. No art or center layout changed.

## Checks run

From `artifacts/hint` with Node 24, after building the workspace API client declarations.

* `vitest run src/components/mascot src/AppShell.navigation.test.tsx --maxWorkers=3` passed all 86 tests. Includes the real scene player with GPU drawing stubbed, wake timing, no frames while asleep, no repeats, interrupted taps, five languages, Reduce Motion and the dock link.
* `node --test mascot-library/versions/v3.2/scripts/{gesture-coordinator,gesture-lifecycle,scene-director,companion,activity-quality,motion}.test.mjs` passed 63 of 64. Both new scene tests passed. The protected-file check stops on `versions/v3.1/approved/v1/evidence/audit-drawn-paw.mjs`. Both the base Git blob and this checkout hash to SHA-256 `8e31e61b001e32133929a93335f753a75afc67406b98b627b05adb6ab6756eb8`. The existing manifest expects `2c035a3a44b029bbafab3354f33e49450d2e8af2233bad3e3f463fae4af960ed`. No protected files or manifests changed.
* `node scripts/check-launch-intro.mjs` and `tsc -p tsconfig.json --noEmit` passed.
* The mobile build, `cap copy ios` and `node scripts/check-native-assets.mjs` passed. All 763 files matched. Vite warned about the large main chunk.
* `git diff --cached --check` passed.

## Still needs an iPhone and iPad screen

1. Wait a minute on Today and in idle Ask. Check the closed eyes and z stay inside the perch. Touch elsewhere, then try touching Hint herself. Check that one stretch feels gentle and the original action still works.
2. Try a single tap on her dock artwork, the Ask label, five quick taps, a slow sequence, and a hold in Ask. Check the delay feels right, the small note fits both themes at large text sizes and VoiceOver reads it once.
3. Repeat with Reduce Motion on. Check that switching apps, opening a receipt or starting a voice or letter interaction leaves no stray mark or delayed navigation.

No Xcode app, browser, Simulator or device session was used. No installation, merge, push or deployment.
