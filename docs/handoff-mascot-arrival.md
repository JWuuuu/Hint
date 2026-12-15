# Daily letter arrival

**MERGED into the local iPhone candidate on December 15, 2026.** Branch `job/mascot-arrival-1215` starts at `e75ebadd`. Motion commit `f2b8706d` remains separate from the Daily seal changes. Daily seal remains unmerged for the Daily owner’s review.

The sealed envelope drifts down on a shallow arc at constant size. Hint watches from the right, looks up and follows the letter down. She returns to the header, blinks and nods as it lands. The envelope fades into the existing card back at its final size. The 860 ms turn follows immediately, with Hint back in idle. The same art, header slot and centre layout remain in place. The player no longer loads a second copy of the card back for the travelling envelope.

## Simulator evidence

Each strip shows the old opening above the new one. The columns sample equivalent parts of the two sequences at different times. Recordings include a short lead and tail. Times below run from the first overlay frame through the first frame with the result heading. New timings are from a separate run with recording off.

| Simulator | Theme | Before | After | Frame strip | Recordings |
| --- | --- | ---: | ---: | --- | --- |
| iPhone SE (2nd generation) | Light | 7.131 s | 2.232 s | [Compare](mascot-arrival/se-light.jpg) | [Before](mascot-arrival/se-light-before.mp4) · [After](mascot-arrival/se-light-after.mp4) |
| iPhone SE (2nd generation) | Dark | 7.089 s | 2.232 s | [Compare](mascot-arrival/se-dark.jpg) | [Before](mascot-arrival/se-dark-before.mp4) · [After](mascot-arrival/se-dark-after.mp4) |
| iPhone 18 Pro Max | Light | 7.112 s | 2.228 s | [Compare](mascot-arrival/max-light.jpg) | [Before](mascot-arrival/max-light-before.mp4) · [After](mascot-arrival/max-light-after.mp4) |
| iPhone 18 Pro Max | Dark | 7.149 s | 2.233 s | [Compare](mascot-arrival/max-dark.jpg) | [Before](mascot-arrival/max-dark-before.mp4) · [After](mascot-arrival/max-dark-after.mp4) |

The [timing samples](mascot-arrival/timing.csv) include the runs with recording on, tap to result, skip and Reduce Motion. The normal tap to result took 2.259 to 2.270 seconds without recording. A tap on “Show my card” about half a second in shortened the opening to 1.412 seconds on SE and 1.397 seconds on Pro Max. Hint’s Reduce Motion setting showed the result on the first overlay frame on both. The zero in the turn column for those runs means there was no turn.

An isolated iOS 27.2 Simulator target ran the mobile Today screen, app shell and actual reveal overlay with a local sealed receipt for The Star. A native display link recorded the app window with timestamps. The MP4s preserve elapsed time, including repeated frames when sampling ran below 30 fps. The test tapped Today’s reveal button and observed the overlay, turn and result on successive animation frames. This checks the local animation and excludes live service latency. No physical device was used.

One integration detail showed up in the recordings. The existing Today screen can briefly expose its result behind the opening fade. The separate Daily seal branch gates both pages through the turn. Keep its guard when reviewing the two changes together.

## Checks

All 2,587 app tests across 218 suites passed. The library build, app and API type checks, mobile build, iOS copy and static preflight passed. All 776 files in the iOS copy matched the mobile bundle. The motion tests cover envelope size, arc, face clearance, the nod, idle, skip, interruption and reduced motion. The card turn still uses the existing reveal hook.

The full mascot suite passed 111 of 112 tests. The approved greeting check fails first at `versions/v3.1/approved/v1/evidence/audit-drawn-paw.mjs`. Running that test on the unchanged candidate reproduced the same failure. Both copies hash to `8e31e61b001e32133929a93335f753a75afc67406b98b627b05adb6ab6756eb8`. The saved manifest expects `2c035a3a44b029bbafab3354f33e49450d2e8af2233bad3e3f463fae4af960ed`. The protected files, manifests and art are unchanged. Jack approved the arrival merge with this pre-existing checksum failure on e75ebadd.
