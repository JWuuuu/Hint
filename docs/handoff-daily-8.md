# Daily for the private demo

**Scan App Features can merge `job/daily-8-1212`.** The branch starts at candidate `22dd694`. Code and tests are in `60e4fad` and `d175e24`. Merge locally with the other jobs and keep the Daily rules in `ios-layout.css`.

## What changed

Daily labels its score and five signals as symbolic in all five languages. The calendar and all three period views use the same set of opened Daily dates. A duplicate counts once. A Tarot timestamp, another reader’s entry, a cleared date, a future date or a sealed card contributes nothing.

With no opened letters the reader sees one empty-state message. One or two letters show only the count. At three, the score and signals average the opened days, the best day comes from that set, and the advice comes from its middle date. The app calculates these symbolic values from the dates and current profile. It does not store historical scores or draw extra cards for a summary.

A sealed receipt takes precedence over late note responses. A missing card confirmation cannot expose a provisional card. The older Daily card component also requires an explicit tap. Reopening an already opened card still restores it.

The date strip now uses short local weekdays for Yesterday and Tomorrow. Today keeps its label and VoiceOver still reads the full dates. Weekday labels and the Suggest and Avoid headings stay on a single line. The arrows, selected centre day, calendar and centre composition remain in place. No changes to Today, Astrology, the Tarot flow or the receipt artwork.

## Checks

- 106 focused tests passed in America/Chicago and the same 106 passed in Asia/Taipei. They cover sealed cards, interrupted note loads and saves, exclusions, period boundaries, averages, best day, the three summary states and label wrapping at both text sizes.
- Five Daily date and note accessibility checks passed across English, Simplified Chinese, Spanish, Japanese and Korean.
- App type check, launch preflight, mobile build, iOS copy, static iOS preflight and unsigned arm64 iOS Debug build passed. All 769 bundled files matched. Bundle SHA-256 was `0084ce403e550520c876bb85bcab91668880374966976b0c504846f32d61436d`. Vite warned about a 511.94 kB chunk.

## Simulator review

The [screenshot index](daily-8/README.md) links all 48 before and after pairs. I reviewed six views per combination on iPhone SE and iPhone 18 Pro Max, light and dark, standard and largest text. The iOS Debug capture used a fixed English Daily screen in the app shell with synthetic December 12 data and no live API calls.

- The sealed day shows five whole dates at standard text and three at largest. All date targets are at least 44 pt wide. The neighbouring labels and both advice headings fit without splitting a word.
- An empty week formerly scored 66. It now shows the empty message. December formerly scored 67. It now shows two opened letters, with the month name intact.
- The yearly score changed from 69 to 65. The [Pro Max year view](daily-8/standard/iphone-18-pro-max/after/light-year-details.jpg) shows December 7, one of the three opened dates, as best day. It used to show February 27. Scroll for the best day at largest text.

One existing detail remains for QA. The decorative Lucky Number is faint in [dark mode](daily-8/standard/iphone-se/after/dark-signals.jpg). The value below it is legible.

## Demo assessment

The [previous estimate](quality-goal.md) was 5/10. My private demo estimate is 8/10. On a phone, visit Daily before opening Today, write a note offline, reconnect and relaunch. Verify that only the note returns and the card stays sealed. Open it once from Today and check that the third distinct letter enables the summary. Confirm the same history and date change on a second device.
