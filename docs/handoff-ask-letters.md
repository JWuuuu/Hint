# Ask letters · Writing paper · December 19, 2026

Round 2 continues on `job/ask-letters-1218` in `hint-ask-letters`. Commit `6f367c33` sits above the Round 1 tip `d0239b1e`. The December 19 correction changes only Ask styling, its regression test and this handoff.

## Writing

The 440 pt layout uses a 388 × 470 pt sheet with 26 pt outer margins. The writing sheet and Write back strip are level. The sheet and first-line starters sit together midway between the top bar and the bottom edge. On short screens the sheet shrinks before the group scrolls. The field has six 42 pt ruled lines at the reference height and scrolls for longer drafts. The sheet contracts above the native keyboard. In very short landscape views the letterhead and then the greeting give way to the field and controls.

The upper right corner holds the live Hint guide. Its slot starts at least 12 pt below the bar on the opening screen. The floating sleep mark is hidden while this slot is active. The phone capture is still needed to tell whether this was the stray mark under the envelope. The sheet carries dictation, voice chat and a wine-colored Send seal. The three starters follow the mockup order and fill the field without sending. Sending starts the request immediately, presses the seal and lifts the sheet in 390 ms. Reduce Motion uses a 150 ms fade. A failed send restores the editable sheet and its notice.

## Correspondence

The reader’s note has a local timestamp and a 0.5° tilt. Long notes and large text use sloped top and bottom edges to keep every line on the paper. Hint’s reply opens with a gold star, keeps paragraph breaks and ends with the signature and two accessible actions. The star pulses during a pending reply unless motion is reduced. The bottom strip reopens the same field. The envelope opens the existing conversations sheet.

The paper and the new copy are scoped to Ask. English, Simplified Chinese, Spanish, Japanese and Korean use localized greetings, dates and times. The default return markup in both shared chat components matches `fabedaf` byte for byte.

## Checks and capture handoff

* Workspace type checks and all 2,608 app tests across 219 files passed. The Ask tests cover all five languages, starter visibility, typing, the outgoing sheet, pending and completed replies, follow-ups, audio, Tarot pairing, safety replies, recording, recovery, limits, history, declared target sizes and the alignment rules for the paper and strip.
* The mock’s 46% soft ink measured 2.59:1 at the shaded edge. At 69% it measures 4.76:1 there and 5.19:1 at the top. The main ink measures at least 11.29:1. Against representative light and dark sky samples the weakest tested text ratios were 6.65:1 and 5.35:1 respectively. These are palette calculations.
* The local mobile build used the same isolated test URLs as Round 1. Capacitor copied the bundle to `artifacts/hint/ios/App/App/public`. All 778 files matched. Bundle SHA-256 is `9a994a990cc80a7f1d8328229735c6071822c84dd7958cc9b95b83eb9349b06d`.
* The manager owns Simulator execution and screenshots. No device was installed or launched in Round 2. The copied bundle uses test endpoints and needs fixture responses for a successful exchange.
