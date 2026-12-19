# Tarot question step

Branch `job/tarot-question-1218` starts at `fabedaf5`. The original implementation and centering correction are local to `hint-tarot-question`.

## What changed

Only QuestionStep changed in TarotRoomFlow.tsx. It loads tarot-question.css with the room bundle. The six Classic images keep their native 2:3 proportions. Love starts raised, upright and horizontally centered. Each selection takes the same center position at 0°. The other five fan out at −16°, −8°, 0°, 8° and 16°. The initial preview leaves the editable question empty and Next disabled. A draft replaces the preview text in place.

The middle rear card keeps a 46 pt tap target below the raised card. The original callback immediately advances to the spread recommendation, so there is no second confirmation or added delay. Reduce Motion skips the transition. The writing line keeps the existing keyboard row, dictation, voice sheet, length warning and submit handler. The new lines and placeholder are translated in all five languages.

## Verification

* Library, app and API type checks passed under Node 24.23.0. Existing dependencies were reused locally because the offline package store was incomplete.
* All 2,605 app tests passed in 218 files. Six cases check that tapping each card centers it, redistributes the other five and submits the matching question. Added checks cover localized names and pressed states, the empty draft, custom text and card submission with an unavailable recommendation service. Updated question placeholder selectors in the existing test and startup checks.
* Mobile build and Capacitor copy to `artifacts/hint/ios/App/App/public` passed. The native asset check matched all 775 files. Bundle SHA-256 `28bf18439fb596e9f6007590cd3672f012a91ab2c436ae06f870379b7c0f0b26`.
* Calculated all six card bounds for both raised and resting positions at 320×568, 375×667, 390×844, 440×956, 768×1024 and 1366×1024. All corners stayed in the fan. This calculation covers card geometry only.

## Capture

No Simulator, device, browser or screenshots were used. Native appearance and touch behavior remain for the manager's capture pass. Check the opening hand, SE and largest text, bright Soft Dawn and dark Deep Sea, and the keyboard with a multiline draft. No installed app was changed.
