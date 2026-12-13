# iPhone comparisons for December 13

Compared the QA merge at `ebbfff71` with `1d16fa70` in the iOS 27.2 Simulator. All 84 pairs use the same sample states within a separate Debug app. The images come from the native app window. The fixtures use local sample readings, controlled responses and scripted speech. They do not exercise microphone hardware, signing or a live account.

| What changed | Result |
| --- | --- |
| Ask | At the largest size the empty composer shrank from 323 to 115 pt on SE and from 290 to 149 pt on Pro Max. Only the placeholder uses the compact scale. |
| Profile | Time used to extend 34 pt past the date. Both are 299 pt wide on SE and 364 pt on Pro Max. |
| Dock | Scrollable pages end above the measured dock, safe area and mascot. The top and mid-scroll frames show the same content position. The bottom frame checks that the last paragraph is reachable. |
| Daily | Only the decorative digits use the existing themed ink. The light fill stays #3f3948. |
| Reading | During entry the guide stays clipped to a 56 pt slot, so the title and controls remain clear. The next frame shows her settled beside the title. Motion timing can vary across launches. |
| Voice | The SE now shows complete lines when following the latest words, including after a failed send. Scrolling back restores earlier words. |
| Today | The [Sprint review](../handoff-today-8.md) recorded 15 pt of clearance on SE. The new standard-size captures keep Dec 12 together in both themes and keep the card and reveal button in place. |

Each size used a separate launch, with UIKit body sizes of 17 and 53 pt. The app reported the matching type scale for every saved image. Standard text and light mode include unchanged views for comparison. The centre positions of the Today controls, Daily number and Astrology tabs were checked against the original captures. Today was repeated at standard size only.

## iPhone SE · largest text

| View | Light | Dark |
| --- | --- | --- |
| Ask composer | [before](iphone-se/largest/before/light-ask.jpg) / [after](iphone-se/largest/after/light-ask.jpg) | [before](iphone-se/largest/before/dark-ask.jpg) / [after](iphone-se/largest/after/dark-ask.jpg) |
| Profile date and time | [before](iphone-se/largest/before/light-aligned.jpg) / [after](iphone-se/largest/after/light-aligned.jpg) | [before](iphone-se/largest/before/dark-aligned.jpg) / [after](iphone-se/largest/after/dark-aligned.jpg) |
| Astrology during scroll | [before](iphone-se/largest/before/light-mid.jpg) / [after](iphone-se/largest/after/light-mid.jpg) | [before](iphone-se/largest/before/dark-mid.jpg) / [after](iphone-se/largest/after/dark-mid.jpg) |
| Astrology at the end | [before](iphone-se/largest/before/light-dock.jpg) / [after](iphone-se/largest/after/light-dock.jpg) | [before](iphone-se/largest/before/dark-dock.jpg) / [after](iphone-se/largest/after/dark-dock.jpg) |
| Astrology at the top | [before](iphone-se/largest/before/light-sky.jpg) / [after](iphone-se/largest/after/light-sky.jpg) | [before](iphone-se/largest/before/dark-sky.jpg) / [after](iphone-se/largest/after/dark-sky.jpg) |
| Voice retry | [before](iphone-se/largest/before/light-voice-retry.jpg) / [after](iphone-se/largest/after/light-voice-retry.jpg) | [before](iphone-se/largest/before/dark-voice-retry.jpg) / [after](iphone-se/largest/after/dark-voice-retry.jpg) |
| Voice reply | [before](iphone-se/largest/before/light-voice-transcript.jpg) / [after](iphone-se/largest/after/light-voice-transcript.jpg) | [before](iphone-se/largest/before/dark-voice-transcript.jpg) / [after](iphone-se/largest/after/dark-voice-transcript.jpg) |
| Daily lucky number | [before](iphone-se/largest/before/light-number.jpg) / [after](iphone-se/largest/after/light-number.jpg) | [before](iphone-se/largest/before/dark-number.jpg) / [after](iphone-se/largest/after/dark-number.jpg) |
| Reading entrance | [before](iphone-se/largest/before/light-header-210.jpg) / [after](iphone-se/largest/after/light-header-210.jpg) | [before](iphone-se/largest/before/dark-header-210.jpg) / [after](iphone-se/largest/after/dark-header-210.jpg) |
| Reading settled | [before](iphone-se/largest/before/light-header-850.jpg) / [after](iphone-se/largest/after/light-header-850.jpg) | [before](iphone-se/largest/before/dark-header-850.jpg) / [after](iphone-se/largest/after/dark-header-850.jpg) |

## iPhone SE · standard text

| View | Light | Dark |
| --- | --- | --- |
| Ask composer | [before](iphone-se/standard/before/light-ask.jpg) / [after](iphone-se/standard/after/light-ask.jpg) | [before](iphone-se/standard/before/dark-ask.jpg) / [after](iphone-se/standard/after/dark-ask.jpg) |
| Profile date and time | [before](iphone-se/standard/before/light-aligned.jpg) / [after](iphone-se/standard/after/light-aligned.jpg) | [before](iphone-se/standard/before/dark-aligned.jpg) / [after](iphone-se/standard/after/dark-aligned.jpg) |
| Astrology during scroll | [before](iphone-se/standard/before/light-mid.jpg) / [after](iphone-se/standard/after/light-mid.jpg) | [before](iphone-se/standard/before/dark-mid.jpg) / [after](iphone-se/standard/after/dark-mid.jpg) |
| Astrology at the end | [before](iphone-se/standard/before/light-dock.jpg) / [after](iphone-se/standard/after/light-dock.jpg) | [before](iphone-se/standard/before/dark-dock.jpg) / [after](iphone-se/standard/after/dark-dock.jpg) |
| Astrology at the top | [before](iphone-se/standard/before/light-sky.jpg) / [after](iphone-se/standard/after/light-sky.jpg) | [before](iphone-se/standard/before/dark-sky.jpg) / [after](iphone-se/standard/after/dark-sky.jpg) |
| Voice retry | [before](iphone-se/standard/before/light-voice-retry.jpg) / [after](iphone-se/standard/after/light-voice-retry.jpg) | [before](iphone-se/standard/before/dark-voice-retry.jpg) / [after](iphone-se/standard/after/dark-voice-retry.jpg) |
| Voice reply | [before](iphone-se/standard/before/light-voice-transcript.jpg) / [after](iphone-se/standard/after/light-voice-transcript.jpg) | [before](iphone-se/standard/before/dark-voice-transcript.jpg) / [after](iphone-se/standard/after/dark-voice-transcript.jpg) |
| Daily lucky number | [before](iphone-se/standard/before/light-number.jpg) / [after](iphone-se/standard/after/light-number.jpg) | [before](iphone-se/standard/before/dark-number.jpg) / [after](iphone-se/standard/after/dark-number.jpg) |
| Reading entrance | [before](iphone-se/standard/before/light-header-210.jpg) / [after](iphone-se/standard/after/light-header-210.jpg) | [before](iphone-se/standard/before/dark-header-210.jpg) / [after](iphone-se/standard/after/dark-header-210.jpg) |
| Reading settled | [before](iphone-se/standard/before/light-header-850.jpg) / [after](iphone-se/standard/after/light-header-850.jpg) | [before](iphone-se/standard/before/dark-header-850.jpg) / [after](iphone-se/standard/after/dark-header-850.jpg) |
| Today date | [before](iphone-se/standard/before/light-today.jpg) / [after](iphone-se/standard/after/light-today.jpg) | [before](iphone-se/standard/before/dark-today.jpg) / [after](iphone-se/standard/after/dark-today.jpg) |

## iPhone 18 Pro Max · largest text

| View | Light | Dark |
| --- | --- | --- |
| Ask composer | [before](iphone-18-pro-max/largest/before/light-ask.jpg) / [after](iphone-18-pro-max/largest/after/light-ask.jpg) | [before](iphone-18-pro-max/largest/before/dark-ask.jpg) / [after](iphone-18-pro-max/largest/after/dark-ask.jpg) |
| Profile date and time | [before](iphone-18-pro-max/largest/before/light-aligned.jpg) / [after](iphone-18-pro-max/largest/after/light-aligned.jpg) | [before](iphone-18-pro-max/largest/before/dark-aligned.jpg) / [after](iphone-18-pro-max/largest/after/dark-aligned.jpg) |
| Astrology during scroll | [before](iphone-18-pro-max/largest/before/light-mid.jpg) / [after](iphone-18-pro-max/largest/after/light-mid.jpg) | [before](iphone-18-pro-max/largest/before/dark-mid.jpg) / [after](iphone-18-pro-max/largest/after/dark-mid.jpg) |
| Astrology at the end | [before](iphone-18-pro-max/largest/before/light-dock.jpg) / [after](iphone-18-pro-max/largest/after/light-dock.jpg) | [before](iphone-18-pro-max/largest/before/dark-dock.jpg) / [after](iphone-18-pro-max/largest/after/dark-dock.jpg) |
| Astrology at the top | [before](iphone-18-pro-max/largest/before/light-sky.jpg) / [after](iphone-18-pro-max/largest/after/light-sky.jpg) | [before](iphone-18-pro-max/largest/before/dark-sky.jpg) / [after](iphone-18-pro-max/largest/after/dark-sky.jpg) |
| Voice retry | [before](iphone-18-pro-max/largest/before/light-voice-retry.jpg) / [after](iphone-18-pro-max/largest/after/light-voice-retry.jpg) | [before](iphone-18-pro-max/largest/before/dark-voice-retry.jpg) / [after](iphone-18-pro-max/largest/after/dark-voice-retry.jpg) |
| Voice reply | [before](iphone-18-pro-max/largest/before/light-voice-transcript.jpg) / [after](iphone-18-pro-max/largest/after/light-voice-transcript.jpg) | [before](iphone-18-pro-max/largest/before/dark-voice-transcript.jpg) / [after](iphone-18-pro-max/largest/after/dark-voice-transcript.jpg) |
| Daily lucky number | [before](iphone-18-pro-max/largest/before/light-number.jpg) / [after](iphone-18-pro-max/largest/after/light-number.jpg) | [before](iphone-18-pro-max/largest/before/dark-number.jpg) / [after](iphone-18-pro-max/largest/after/dark-number.jpg) |
| Reading entrance | [before](iphone-18-pro-max/largest/before/light-header-210.jpg) / [after](iphone-18-pro-max/largest/after/light-header-210.jpg) | [before](iphone-18-pro-max/largest/before/dark-header-210.jpg) / [after](iphone-18-pro-max/largest/after/dark-header-210.jpg) |
| Reading settled | [before](iphone-18-pro-max/largest/before/light-header-850.jpg) / [after](iphone-18-pro-max/largest/after/light-header-850.jpg) | [before](iphone-18-pro-max/largest/before/dark-header-850.jpg) / [after](iphone-18-pro-max/largest/after/dark-header-850.jpg) |

## iPhone 18 Pro Max · standard text

| View | Light | Dark |
| --- | --- | --- |
| Ask composer | [before](iphone-18-pro-max/standard/before/light-ask.jpg) / [after](iphone-18-pro-max/standard/after/light-ask.jpg) | [before](iphone-18-pro-max/standard/before/dark-ask.jpg) / [after](iphone-18-pro-max/standard/after/dark-ask.jpg) |
| Profile date and time | [before](iphone-18-pro-max/standard/before/light-aligned.jpg) / [after](iphone-18-pro-max/standard/after/light-aligned.jpg) | [before](iphone-18-pro-max/standard/before/dark-aligned.jpg) / [after](iphone-18-pro-max/standard/after/dark-aligned.jpg) |
| Astrology during scroll | [before](iphone-18-pro-max/standard/before/light-mid.jpg) / [after](iphone-18-pro-max/standard/after/light-mid.jpg) | [before](iphone-18-pro-max/standard/before/dark-mid.jpg) / [after](iphone-18-pro-max/standard/after/dark-mid.jpg) |
| Astrology at the end | [before](iphone-18-pro-max/standard/before/light-dock.jpg) / [after](iphone-18-pro-max/standard/after/light-dock.jpg) | [before](iphone-18-pro-max/standard/before/dark-dock.jpg) / [after](iphone-18-pro-max/standard/after/dark-dock.jpg) |
| Astrology at the top | [before](iphone-18-pro-max/standard/before/light-sky.jpg) / [after](iphone-18-pro-max/standard/after/light-sky.jpg) | [before](iphone-18-pro-max/standard/before/dark-sky.jpg) / [after](iphone-18-pro-max/standard/after/dark-sky.jpg) |
| Voice retry | [before](iphone-18-pro-max/standard/before/light-voice-retry.jpg) / [after](iphone-18-pro-max/standard/after/light-voice-retry.jpg) | [before](iphone-18-pro-max/standard/before/dark-voice-retry.jpg) / [after](iphone-18-pro-max/standard/after/dark-voice-retry.jpg) |
| Voice reply | [before](iphone-18-pro-max/standard/before/light-voice-transcript.jpg) / [after](iphone-18-pro-max/standard/after/light-voice-transcript.jpg) | [before](iphone-18-pro-max/standard/before/dark-voice-transcript.jpg) / [after](iphone-18-pro-max/standard/after/dark-voice-transcript.jpg) |
| Daily lucky number | [before](iphone-18-pro-max/standard/before/light-number.jpg) / [after](iphone-18-pro-max/standard/after/light-number.jpg) | [before](iphone-18-pro-max/standard/before/dark-number.jpg) / [after](iphone-18-pro-max/standard/after/dark-number.jpg) |
| Reading entrance | [before](iphone-18-pro-max/standard/before/light-header-210.jpg) / [after](iphone-18-pro-max/standard/after/light-header-210.jpg) | [before](iphone-18-pro-max/standard/before/dark-header-210.jpg) / [after](iphone-18-pro-max/standard/after/dark-header-210.jpg) |
| Reading settled | [before](iphone-18-pro-max/standard/before/light-header-850.jpg) / [after](iphone-18-pro-max/standard/after/light-header-850.jpg) | [before](iphone-18-pro-max/standard/before/dark-header-850.jpg) / [after](iphone-18-pro-max/standard/after/dark-header-850.jpg) |
| Today date | [before](iphone-18-pro-max/standard/before/light-today.jpg) / [after](iphone-18-pro-max/standard/after/light-today.jpg) | [before](iphone-18-pro-max/standard/before/dark-today.jpg) / [after](iphone-18-pro-max/standard/after/dark-today.jpg) |
