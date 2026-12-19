# Tarot question step, round 4

Branch `job/tarot-question-1218` in `hint-tarot-question` continues from `d622bdc1`. The changes are confined to the question step, its stylesheet, translations and component tests. Hint and the top controls stay in their original positions.

## Behavior

* Back from the spread returns a borrowed question to the center card and leaves the writing line empty. Typed and dictated drafts return to the line, including text identical to a card prompt. The source is tracked in memory for the current room visit. The saved session format is unchanged.
* The hand follows horizontal movement and settles to the nearest card over 280 ms. Each change of the nearest card requests a soft tick through the existing feedback helper. Taps and arrow keys still turn in steps. Reduce Motion skips travel.
* The side cards fade at their name plates. A soft pool of room accent light sits below the center. The caption contains only the theme and question. The headline checks its line count on wider phones and adjusts its size and available width beside Hint.

## Verification

* Library, API and app type checks passed under Node 24. All 2,615 app tests passed in 218 files. The focused run passed 36 cases, including Back from both card submission paths, typed and dictated returns, fractional movement, reversal, tick counts, settling, wrapping, vertical drag rejection and Reduce Motion.
* The build and Capacitor copy to `artifacts/hint/ios/App/App/public` passed. All 775 bundled files matched. Bundle SHA-256 `a9400110c13029c731049fe04cbcc21df49c9bf2ad1b977e972812589a951a01`.
* The copied styles retain the mirrored 104 and 176 pt resting offsets at 440 pt width. The half step computes to 52 pt of travel, 3.25° rotation and 88% scale. The removed caption key is absent from the bundle.

## Native capture

No Simulator, device or browser was run. The manager's capture pass covers actual title wrapping, side card fades and the feel of dragging and settling. The installed app was unchanged.
