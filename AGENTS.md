# Repository contribution conventions

- Use the human contributor's configured Git name and email for new commits. Do not attribute authorship, committer identity, or co-authorship to an AI assistant.
- Preserve existing human author identities when moving or applying commits.
- Use descriptive branch and tag names without AI tool names or prefixes.
- The active repository is https://github.com/JWuuuu/Hint. Keep setup and handoff links pointed at this repository.

## Hint app scope

Hint is the installed iPhone and iPad app. Apply this to development, rescans, reviews, ratings and follow-up tasks in this project.

- Unless the user explicitly asks for a website or browser check, do not open My Daily Hint, launch a browser, run browser tests or use a browser preview. Keep website work separate from app work.
- Use the iOS app target for verification. Build the bundled interface locally when needed. Verify interactions on iPhone and iPad with Xcode, Simulator or a physical device.
- If native execution is blocked, report what could be checked and what could not. Do not fall back to the website or claim an installed app changed based on a source edit, test or build.
- Keep checks focused on the requested change. Avoid repeated full scans and respect parallel work in other checkouts.
