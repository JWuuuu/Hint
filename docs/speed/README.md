# Welcome and tester screen comparisons

An isolated iOS Simulator build loaded the mobile bundles from `882234c2` and `6917fc9e` in turn. UIKit captured the English welcome screen and the invitation form reached by activating Begin. Both builds ran offline in dark mode at the default 17-point body size. Screen dimensions below use points. Launch timing was recorded separately.

All 12 pairs had the same visible text. The captured bounds matched for 60 labeled elements across the pairs, including Begin, the code field, Retry connection, Connect and Explore first. No JavaScript errors were recorded. The guide and background can move between frames, so the comparison covers layout and content.

| Simulator | Width × height | Screen | Before | After |
| --- | --- | --- | --- | --- |
| iPhone SE (2nd generation) | 375 × 667 | Welcome | [Before](se-welcome-before.jpg) | [After](se-welcome-after.jpg) |
| iPhone SE (2nd generation) | 375 × 667 | After Begin | [Before](se-begin-before.jpg) | [After](se-begin-after.jpg) |
| iPhone 18 Pro Max | 440 × 956 | Welcome | [Before](max-welcome-before.jpg) | [After](max-welcome-after.jpg) |
| iPhone 18 Pro Max | 440 × 956 | After Begin | [Before](max-begin-before.jpg) | [After](max-begin-after.jpg) |
| iPad (A16) | 1180 × 820 | Welcome | [Before](a16-welcome-before.jpg) | [After](a16-welcome-after.jpg) |
| iPad (A16) | 1180 × 820 | After Begin | [Before](a16-begin-before.jpg) | [After](a16-begin-after.jpg) |
| iPad (A16) | 820 × 1180 | Welcome | [Before](a16-portrait-welcome-before.jpg) | [After](a16-portrait-welcome-after.jpg) |
| iPad (A16) | 820 × 1180 | After Begin | [Before](a16-portrait-begin-before.jpg) | [After](a16-portrait-begin-after.jpg) |
| 13-inch iPad Pro | 1376 × 1032 | Welcome | [Before](pro13-welcome-before.jpg) | [After](pro13-welcome-after.jpg) |
| 13-inch iPad Pro | 1376 × 1032 | After Begin | [Before](pro13-begin-before.jpg) | [After](pro13-begin-after.jpg) |
| 13-inch iPad Pro | 1032 × 1376 | Welcome | [Before](pro13-portrait-welcome-before.jpg) | [After](pro13-portrait-welcome-after.jpg) |
| 13-inch iPad Pro | 1032 × 1376 | After Begin | [Before](pro13-portrait-begin-before.jpg) | [After](pro13-portrait-begin-after.jpg) |

On both iPads, the tester form retained 53 points of vertical scroll range and no horizontal overflow. In the earlier landscape capture on iPad (A16), one extra unlabeled element was wholly outside the right edge of the screen. The form and helper text remained visible in all captures.
