# Tarot question step, round 3

Branch `job/tarot-question-1218` in `hint-tarot-question`. Commit `24fd6388` follows `2a0261a1`. The changes in TarotRoomFlow.tsx stay within QuestionStep. The controls, Hint slot, spread recommendation and later steps are unchanged.

## Interaction

Love starts upright between Justice and Temperance. The Magician and Moon are the outer cards. The Hermit comes into view on the first turn. Exactly five cards render at a time, and each has its own button. A side tap brings that card to the middle. Horizontal swipes and arrow keys move one place in either direction and wrap. Reduce Motion makes the turn instant.

The center button and a blank writing line's send button both use the centered question through the original haptic and submission callbacks. Turning leaves a draft intact. Send prefers the written or dictated draft. The helper line and its five translations are gone.

## Verification

* Library, API and app type checks passed on Node 24. All 2,609 app tests passed in 218 files. The 29 focused cases passed, including all six center submissions, localized button names, wrapping, swipe direction, vertical drag rejection, duplicate click prevention, draft handling and offline recommendations.
* Mobile build and Capacitor copy to `artifacts/hint/ios/App/App/public` passed. The native comparison matched all 775 files. Bundle SHA-256 `135546ae013d2f7d3067c47e07ef162252856f5d9b2cf0312d38c7dcb6d9c710`.
* At 440 × 956 pt the CSS computes a 188 × 326 pt center and mirrored offsets of 104 and 176 pt. Side cards scale to 76% and 60% at 6.5° and 13°. Calculated button widths stay at least 44 pt across the checked 320, 375, 390, 440 and 600 pt content widths. These are layout calculations.

## Native capture

The placeholder translation ends at the last letter. The question markup has no trailing icon, red decoration or text after it. The writing line now draws its prompt as a separate plain text layer and hides the empty, unfocused WebKit field visually. The exact source of the reported red mark could not be confirmed from the supplied target mockup. Check that spot on the next capture, along with the two-line title beside Hint, the SE, largest text, Soft Dawn and the keyboard. No Simulator, browser or device was run. The installed app was unchanged.
