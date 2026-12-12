# iPhone visual review for the private demo

**Scan App Features can merge `job/qa-sweep-1212`.** The branch starts at `22dd694`. Keep the Daily calendar rules when integrating the question field changes in `ios-layout.css`. The question grid uses the candidate’s existing `tarot-suggestions` class. Keep the candidate’s Pick and iPad logic.

I rate the visual review **6/10 before and 8/10 after** for the demo. The starting point is the [accessibility estimate](quality-goal.md), since the old review had no separate visual sweep score. The major overlaps and broken labels have been addressed. The remaining phone and cross-branch checks are below.

## Evidence

I compared [310 pairs from this branch](qa-sweep/README.md), including the final retakes. The gallery also links 38 pairs showing findings on other branches. Those features change independently. For example, the QA build still has the original Today tiles. The Today branch supplies the corrected tiles.

| iOS 27.2 Simulator | Standard body, 17 pt | Largest body, 53 pt |
|---|---|---|
| iPhone SE, 2nd generation, 375 × 667 pt | 39 views per theme | 39 views per theme |
| iPhone 18 Pro Max, 440 × 956 pt | 38 views per theme | 39 views per theme |

Each entry covers both builds, light and dark. The standard Pro Max shows the Today room tiles without scrolling. The other configurations include a scrolled view. Each capture records the UIKit app window in an isolated Debug target with the real bundled components, local English examples and remote requests blocked. Network failures in the History and reading examples are intentional. The blank space in the keyboard example is a 295 pt simulated keyboard inset. The capture contains no system keyboard. All 620 images matched the requested appearance, body size and viewport. The capture logs recorded no script failures.

The walkthrough covers consent, Today, Daily, Astrology, Rooms, Ask, History and a saved reading, Journal, Animal Tarot, Compatibility, Dream, Profile and editing, Settings, language selection, storage, services and all five help pages. It follows Tarot through question entry, room settings, recommendation, setup, preparation, shuffle, cut, Pick, reveal and reading. See the separate jobs for opening, check-in, Daily periods, full-screen voice and receipts.

## Changes on this branch

* `68fe65b` gives the question composer its own row. The [long draft before](qa-sweep/iphone-se/largest/before/dark-draft.jpg) covered the last suggestions. The [new row](qa-sweep/iphone-se/largest/after/dark-draft.jpg) keeps the suggestions scrollable above the field. The five-line limit stays in place.
* `0aa80b1` fits enlarged Home and Tarot Room labels, gives long prompts a full row as needed, and lets the recommendation caption wrap independently of the count. The featured History summary no longer extends past its link. Compare [before](qa-sweep/iphone-18-pro-max/largest/before/light-history.jpg) and [after](qa-sweep/iphone-18-pro-max/largest/after/light-history.jpg).
* `a8a8f18` fits Profile Home and the [date format](qa-sweep/iphone-se/largest/after/dark-profile-edit.jpg), the [Present label](qa-sweep/iphone-18-pro-max/largest/after/light-reveal.jpg) and the [reading placeholder](qa-sweep/iphone-se/largest/after/light-reading.jpg). Typed messages keep the body scale. The centre layouts, card positions, selection flow and receipt artwork are unchanged.

After capture, the suggestion grid and matching selector were renamed to match the class in the candidate. The declarations and other markup did not change. The 202 focused tests passed again across 11 suites. TypeScript, the mobile build, iOS copy, asset matching and static release checks passed. All 768 files matched SHA-256 `c66aa380ccd59812477b725e2aa9a9c982d568584a833ecbf293c2194996b1f1`. Vite reported a bundle size warning.

## Findings in the matching jobs

* Today pauses the dock mascot while check-in is open, including offline. The opened letter can continue below the card. The previous date clears the card and the room tiles keep whole words.
* Daily keeps complete date cells and intact Suggest and Avoid labels. Short local weekdays replace the long relative names. VoiceOver still reads the full dates. Empty and low-count periods intentionally have no score section.
* Opening separates the greeting from the mascot and fits the code and date fields. Voice keeps the mascot clear of the paused label. Receipts separate the header, paper and reading switch, with both Photos recovery actions visible on the SE.
* The iPad branch has its own review of Pick and room style on the A16 and Pro 13 in both orientations.

## Still worth checking

* [Ask on SE](qa-sweep/iphone-se/largest/after/light-ask.jpg) has little space above the enlarged composer. [Profile time](qa-sweep/iphone-18-pro-max/largest/after/light-profile-edit.jpg) extends farther right than adjacent fields. The date and time fit the viewport. Check the focused fields and the real keyboard with VoiceOver.
* [The dock can meet moving text](qa-sweep/iphone-se/largest/after/dark-astrology.jpg) at the bottom of a scrolling page. The corrected check-in dialog has a separate, clear foreground. Check long scrolling, actual focus movement and live text-size changes on the phone.
* [The dark decorative lucky number](qa-sweep/findings/max/standard/after/dark-daily-signals.jpg) is faint. Its text value is readable below. [The mascot can cross the reading header briefly](qa-sweep/findings/max/standard/after/light-receipt-receipt-source.jpg) before settling. This is the source reading, before the receipt opens.
* [The SE transcript](qa-sweep/findings/se/largest/after/dark-voice-voice-retry.jpg) follows the newest words and can show part of an older line at the top. Check scrolling during real dictation. Also check calls, audio routing, Photos, sharing and day rollover on a signed phone.

Repeat the main paths after integration. These are separate Simulator builds and do not establish an installation on Jack’s phone.
