# b9 review notes

Branch `job/b9-review-notes-1212` in `hint-b9-review-notes` starts at candidate `05dcee1`. Commit `8a14f99` adds the four English and Simplified Chinese documents. The following commit adds this handoff. Documentation only, ready for review by Scan App Features.

## Material for release

| File | Use |
| --- | --- |
| [App Review notes](release/app-review-notes.md) | Choose one language. The two review paths demonstrate the daily journal and question-based Tarot experience for Guideline 4.3(b). Replace the code placeholder in the private submission field only. |
| [TestFlight What to test](release/testflight-what-to-test.md) | Paste the matching language into the build’s tester instructions. |
| [Tester welcome](release/tester-welcome.md) | Send with the invitation. Provide each tester’s code separately. Update in place to keep saved letters. |
| [Reviewer tester code](release/reviewer-tester-code.md) | Private operator instructions for issuance, capacity checks, first entry, replacement and retirement. The label and five-device allocation are examples. |

The connection step comes after the greeting and before the profile form on a new installation. Today opens the letter. Daily keeps the note for that date. The current Settings page calls the storage row “Profiles & storage”. It groups Support and Privacy Policy under “A little guidance”. Copy report is conditional, so the welcome note also gives TestFlight and email paths that do not depend on diagnostics.

## Checks run

* 219 app tests passed in 16 files covering release onboarding, connection success and failure, consent, device sessions, Profile, help pages, optional diagnostics, Daily startup and receipt sharing.
* Four tests passed in `artifacts/api-server/src/lib/testerInvites.test.ts`, including code format and agreement between the server and the invitation script. `node --check lib/db/scripts/invites.mjs` passed. No invitation commands were run against a database.
* The workspace client declaration build, launch intro check and app TypeScript check passed with Node 24. The mobile build, `cap copy ios` and native asset comparison passed with 763 matching files. Vite warned about the main chunk size.
* Checked both languages, relative links, matching operator commands, reviewer placeholders and absence of printed invitation codes. Matched 29 labels and contact details in the copied iOS bundle. The two What to test texts are 995 and 404 characters.
* `git diff --cached --check` passed.

## Still unverified

Before submission, use the target service and a spare device to validate a dedicated invitation and remaining capacity. No live code was issued, redeemed or revoked. No service, review or TestFlight submission was changed. The notes describe this candidate. Recheck the labels and report path if another branch changes Settings.

On iPhone and iPad, check first entry in both languages, consent choices, the two reading paths, saved letters after an in-place update, the email composer and TestFlight feedback. Confirm the submission field contains the actual tested code and that the support mailbox is monitored. The guideline rationale is for review and cannot establish approval.

No browser, Xcode app, Simulator or device session was used. No installation, merge, push or deployment.
