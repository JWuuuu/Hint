# iPad screen review

For each theme, Before shows candidate `882234c` and After shows this branch. Preview is a separate experiment for the teammate designing the Today, Daily and Astrology centres. Only the background changes on those three screens in the app.

| Simulator | Portrait | Landscape |
| --- | --- | --- |
| iPad A16 | [Compare](a16/portrait/README.md) | [Compare](a16/landscape/README.md) |
| iPad Pro 13 | [Compare](pro13/portrait/README.md) | [Compare](pro13/landscape/README.md) |

## Wider centres for design review

The preview build used a temporary stylesheet on top of the same screens. None of its width or column changes are in the app.

| Screen | What to compare |
| --- | --- |
| Today | The iPad Pro leaves a large gap between the room links and dock in portrait. The preview gives the check-in up to 42 rem. On [A16](a16/portrait/light-today-preview.jpg), putting energy beside the card opens a larger gap below. Keep the stacked A16 layout unless more content fills that space. |
| Daily | The journal feels narrow beside the report on the smaller iPad. The [preview](a16/portrait/light-daily-preview.jpg) uses a 1.3 to 1 split and a 24 pt gap. It gives the journal more space, but it also shortens the headline line length. Check longer translations before adopting it. |
| Astrology | The current guide uses little of the landscape width. Expanding from 42 to 68 rem gives the [tool grid](pro13/landscape/dark-astrology-preview.jpg) room, but makes the birth chart button very long. Consider widening the grid alone. |

## Capture method

These are native iPad Simulator screenshots of Hint’s mobile bundle with local examples and HTTP requests blocked. Each pass opens the same app components at standard text size and captures the light and dark themes. History includes an offline retry state, a sample conversation and a locally saved three-card letter. The direct detail route intentionally uses the same split view as History with that letter selected. The two captures show both entry paths.

The Pro 13 portrait baseline fits the Settings footer on the initial screen, so the footer comparison links to that initial image. Larger type in the new sidebar requires a small scroll. Local Daily copy and animated stars can vary between launches.

## Review findings

* The first related Privacy link moved from 1,199 pt below the top of the window to 95 pt, or 120 pt on A16 portrait where the sidebar heading wraps. All four related links are visible together.
* Name and birthday fit side by side on the Pro 13 and in A16 landscape. A16 portrait keeps them stacked. The tester field remains beside Connect in Storage.
* History shows the whole set of filter labels across rows and keeps its letter scrollable. The no-letter view uses two columns for the astrology shortcuts.
* The welcome card in Ask sits between the navigation area and composer. Saved conversations put the history control, New conversation and the save status on a common line.
