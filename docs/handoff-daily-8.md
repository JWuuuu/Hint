# Daily for the private demo

Branch `job/daily-8-1212` starts at candidate `22dd694`. Code and tests are in `60e4fad`. The branch is local and awaits integration by Scan App Features.

## What changed

Daily labels its score and five signals as symbolic in all five languages. The calendar and all three period views now use the same set of opened Daily dates. A duplicate counts once. A Tarot timestamp, another reader’s entry, a cleared date, a future date or a sealed card contributes nothing.

With no opened letters the reader sees one empty-state line. One or two letters show only the count. At three, the score and signals average the opened days, the best day comes from that set, and the advice comes from its middle date. The app calculates these symbolic values from the dates and current profile. It does not store historical scores or draw extra cards for a summary.

A sealed receipt takes precedence over late note responses. A missing card confirmation cannot expose a provisional card. The older Daily card component also requires an explicit tap. Reopening an already opened card still restores it.

The existing date row fits five whole dates on the two target phone sizes, three at larger text sizes, and seven where the strip has at least 332 pt. Arrows, the selected centre day, calendar and full spoken dates remain in place. Calendar captions and advice labels use the existing compact Dynamic Type sizes. The centre composition, Today, Astrology, Tarot flow and receipt artwork are unchanged.

## Checks

- 104 focused tests passed in America/Chicago and the same 104 passed in Asia/Taipei. Coverage includes sealed cards, interrupted note loads and saves, period boundaries, duplicates, exclusions, best day, category averages and the three summary states.
- Daily date and note accessibility checks passed in English, Simplified Chinese, Spanish, Japanese and Korean. After the last caption change, all 45 tests in the affected Daily and mobile style suites passed again.
- Shared declarations, app type check, launch preflight, mobile build, Capacitor iOS copy and static iOS preflight passed. All 769 bundled files matched. Bundle SHA-256 was `258dbaf32d613b38678f5c7d42c89e330a8b6b988e1ba80287a465d1aa71af2e`. Vite warned about a 511.94 kB chunk.

## Simulator review

The isolated iOS Debug fixture mounts Daily in the app shell with a synthetic sealed December 12 card, an empty week, two December letters and three letters for the year. It makes no live API calls. Before the change the empty week scored 66, the month scored 67 and the year chose February 27 even though the three letters were opened December 7, 8 and 9.

The [SE baseline](daily-8/largest/iphone-se/before/) has six views in each theme at the largest text size. [Day](daily-8/largest/iphone-se/before/light-day.jpg) clipped the neighbouring dates. [Month](daily-8/largest/iphone-se/before/light-month-count.jpg) split December, and [signals](daily-8/largest/iphone-se/before/light-signals.jpg) broke both advice headings across lines.

Only the SE baseline is available so far. The matching after images and the iPhone 18 Pro Max matrix are pending. The mobile build alone cannot establish visual fit.

## Demo assessment

The [previous estimate](quality-goal.md) was 5/10. The current estimate is 7.5/10 pending native comparison. On a phone, visit Daily before opening Today, write a note offline, reconnect and relaunch. Verify that only the note returns and the card stays sealed. Open it once from Today, then check that the third distinct letter enables the summary. Confirm the same history and date change on a second device.
