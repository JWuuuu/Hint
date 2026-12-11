# Hint | Product, release and revenue audit

December 11, 2026 · Private iPhone candidate · 40 scored areas

**Overall 4.7/10.** The strongest journey is choosing a question, drawing cards, discussing a reading and keeping a shareable receipt. The first priority is protecting saved work across day changes and failed requests. The current build also lacks a demonstrated way to collect money, restore paid access and measure whether paying readers return.

| Question | Score | Weight |
| --- | ---: | ---: |
| How complete is the product experience? | 6.9 | 45% |
| How ready is this exact build for release? | 3.8 | 30% |
| How ready is the business to earn recurring revenue? | 1.7 | 25% |

I chose these weights to reflect the goal of a complete, profitable app. Each area within a section has equal weight. The overall score uses unrounded means. Scores measure evidence available today. A zero means I found no demonstrated working path, 5 means partial or fragile, 7 means a useful core with open gaps, and 9 requires reliable real-world use. A business score of 10 would require repeatable profitable sales, retention and evidence that growth can continue. These are judgments, not percentages of code written, likelihoods of success or revenue projections.

## What to fix first

**1. Recover notes after a sealed card expires.** A simulated database held a valid sealed receipt. The real daily service accepted a note at 23:59:59 UTC on December 11. At 00:00:01 UTC on December 12, requesting the previous date raised DAILY_READING_EXPIRED before the service could read the saved note. The simulated record still contained the text. The app permits note entry before reveal and clears its confirmed draft. A reader can lose access to their words.

Return saved note text independently of reveal eligibility. Exclude expired card details and keep the reward locked. Test a sealed card with a note, an opened card, an intentionally cleared note, no prior record and a retry after losing the save response. Use a real disposable database before signing off. Check `DailyPullView.tsx`, `routes/history.ts` and `modules/hint/dailyTarot.ts`.

**2. Stop reporting false profile sync.** In the real profile hook with a simulated HTTP client response, a missing profile followed by a successful-looking HTML startup page returned a malformed save result. The locally saved name remained Reader while storage status changed to synced. A reader could believe a device-only change is recoverable remotely.

Accept only a valid profile response that matches the submitted fields and current owner context. Otherwise preserve the local profile and show local or retry. Test a startup page, stale valid JSON, a changed profile, normal save, failed save, relaunch and a successful retry. Check `lib/useProfile.ts`, `MeView.tsx` and `Postscript.tsx`.

**3. Use one time for a given day's score.** Today passes local noon for the server day. Daily starts the same date at local midnight. The moon calculation uses the time of day. I ran the real calculation at both times on every day of 2026 in America/Chicago, with the same fictional reader, birth date April 17, 2000, and a seven-day streak. Overall scores differed on **109 of 365 dates**. On March 19 the inputs produced 71 for Today and 65 for Daily. This is one fixture, not the percentage of users affected.

Use one date and time convention for Today, Daily, period results and shared receipts. Run all 365 dates again, plus leap day, daylight saving transitions, travel, UTC rollover and return from background. Check `HomeDashboard.tsx`, `dailyReceipts.ts`, `DailyPullView.tsx`, `DailyReportCard.tsx` and `dailyReport.ts`.

**4. Decide how streaks affect period summaries.** The day view includes the current streak. The period builder omits it. With a 14-day streak and the same December 11 date at midnight, one daily calculation gave 71 and the unadjusted input used for a period gave 67. This compares two calculations for one day, not a day with a weekly average. The score formula can add up to four points, with smaller bonuses for some categories.

Either show the streak separately or preserve the historical inputs and state exactly which scores are averaged. The current period view calculates the entire period, including remaining days. Separate these reflections from actual days read and saved past results. Verify sample counts, best day and averages for an empty period and a partial week.

**5. Respect the Rooms preview setting.** With the previews checkbox off, the rendered Rooms screen still linked to Dreams and showed “Tell me what you saw.” The catalog uses `dreams` while the filter and badge check `dream`. The destination clearly explains the examples, but the directory presents it as live. Fix both the filtering and badge using one shared status. Verify the toggle, search, translated results and direct entry. Check `modules.tsx`, `RoomsLibrary.tsx` and `DreamView.tsx`.

**6. Make Animal Tarot saves discoverable.** Source inspection shows a revealed card offers Save to Collection while the release configuration closes Collection and hides its link. The saved item can be hard to find. Provide a visible way to reopen the saved animal or hide the action until the destination is accessible. Test offline saves and relaunch. Check `AnimalTarotView.tsx` and `releaseFeatures.ts`.

The first five findings come from new diagnostic checks. The sixth is a source finding. None has been repaired during this audit.

## Full scorecard

### Product experience · 6.9/10

| Area | /10 | Evidence and remaining work |
| --- | ---: | --- |
| Launch and onboarding | 7.5 | Skip and delayed controls exist. Check first entry, interrupted setup and the first useful result without optional details. |
| Tester access | 6.5 | Cold service checks and saved credentials exist. Test fresh installs on shared Wi-Fi, full codes and expired sessions. |
| Today and return visits | 7.0 | Opened letters can survive a restart. Reconcile the score and reset date with Daily and guard against duplicate rewards. |
| Daily cards, notes and periods | 5.0 | Sealed cards stay sealed. Fix inaccessible notes, score differences, future dates and summaries before promoting return visits. |
| Tarot setup, shuffle, cut and reveal | 8.0 | Substantial reading flow with deferred image loading. Measure first flip, rapid gestures and seven-card spreads on a phone. |
| Tarot interpretation and recovery | 7.5 | Fallback labels, retries and draw matching are present. Review actual answer quality, specificity and saved fallback fidelity. |
| Classic fronts as artwork | 9.0 | 78 unique approved finals match their proofs. Check fine symbols and titles at actual spread and receipt size. |
| Deck delivery and selection | 5.0 | Existing decks work in source. The remake is absent from the build. Verify every ID, orientation, saved reading and export after integration. |
| Ask text and Tarot handoff | 8.0 | Editable question transfer and retries exist. Check long threads, clearing, reconnect and repeated taps across both rooms. |
| Voice input and playback | 6.5 | Interruption and retry tests exist. Prove microphone denial, interruptions, long speech, Bluetooth and fallback on hardware. |
| Journal | 8.0 | Save confirmation, draft persistence and retry keys are covered. Exercise long entries, full storage and repeated interruption. |
| History and reading detail | 7.0 | Better recent items and invalid-response handling. Verify older items, local storage pressure and full archive access. |
| Receipts and sharing | 7.5 | Export and retry logic exists. Prove native share cancellation, Photos denial, long text and shared link destinations. |
| Profile and photo | 6.0 | Photo races have coverage. A failed remote save can appear synced. Verify correct birth details after relaunch. |
| Astrology and transits | 6.5 | Chart calculation, sign views and transits exist. Compare known fixtures, unknown birth time, changed place, time zones and provider outages. |
| Compatibility and invitations | 6.5 | Shared-chart flow and retries exist. Test both people, expired links, interrupted acceptance and clearing on either side. |
| Animal Tarot | 6.0 | Reveal and local storage exist. A visible collection action points readers toward a room that is closed. |
| Rooms and discovery | 6.0 | Search and filters exist. The preview toggle misses Dreams. Avoid presenting an unfinished destination as live. |
| Visual identity and mascot | 8.0 | The illustrated identity is distinctive. Check star clearance, mascot overlap, heat and readability on real screens. |
| Accessibility and languages | 6.0 | Five language sets and focus fixes exist. Verify large type, VoiceOver, Reduce Motion, language switching and long translations. |

### Release and reliability · 3.8/10

| Area | /10 | Evidence and remaining work |
| --- | ---: | --- |
| Code integration | 4.0 | A reproducible patch exists, but the active development checkout is older and the clean-source check blocks the review copy. |
| Automated tests | 8.0 | Broad regression coverage and a passing mobile web build. Add the five missing checks below, plus database and device coverage. |
| Signed iPhone evidence | 2.0 | No signed device run for this candidate. Prove clean installation and upgrade without losing prior data. |
| Browser and native journey | 3.0 | Older browser evidence belongs to another revision. A local listener was blocked for the current one. |
| Performance and package size | 5.0 | The built web folder uses about 277 MiB on disk. Card backs account for about 159 MiB. Measure startup, memory, animation and heat. |
| Hosting and provider continuity | 3.0 | A prior idle start exceeded 90 seconds. Verify cold and warm behavior, model overrides, failures and capacity. |
| Database and recovery | 3.5 | Transaction logic and integration fixtures exist. Verify live lifetime, backups, restore, migration and rollback on a disposable copy. |
| Identity and device replacement | 3.0 | A device credential is present. Cross-device restore and support recovery remain unproven. Local profile switching is not account recovery. |
| Consent, data and support | 5.5 | Consent, privacy copy and history controls exist. Verify what persists locally and remotely, deletion fulfillment, incoming invites and support response. |
| Crash and failure monitoring | 2.0 | No demonstrated production incident and crash workflow. Obtain versioned failure metrics with private content excluded. |
| Store and distribution | 3.0 | Native project and static checks exist. Confirm reviewer entry, listing, support, disclosures, build number and distribution with the actual binary. |

### Commercial readiness · 1.7/10

| Area | /10 | Evidence and remaining work |
| --- | ---: | --- |
| Reason to return | 5.0 | A daily letter, archive and streak support repeat use. Measure how many new readers actually return and what they value. |
| Paid offer and pricing | 2.0 | Membership copy suggests benefits. Define one deliverable benefit, free allowance, upgrade point and testable price. |
| Purchase and unlock | 0.0 | No end-to-end payment, transaction verification or access grant found in the reviewed app and server. |
| Purchase restoration and lifecycle | 0.0 | No demonstrated restore, expiry, refund, revocation or replacement-phone handling for paid access. |
| Acquisition and referral | 3.0 | Receipts can be shared. Verify recipient landing, install, invitation and first reading attribution. |
| Conversion analytics | 2.0 | Optional tracking hooks exist. Establish delivery, deduplication and linked first-read, return, purchase and renewal events. |
| Retention and willingness to pay | 1.0 | No measured cohort retention, paid take-up or renewal evidence was available in the project. |
| Cost and contribution per payer | 2.0 | Request limits exist. Measure actual reading, retry, voice, chart and hosting cost for average and heavy users. |
| Repeatable profitable growth | 0.0 | No evidence of sustained positive contribution after acquisition costs. No revenue forecast is justified. |

## Exact build and deck status

The review copy is `hint-recovery` on base `0d2038c` plus local changes. The v3 patch covers 95 application files compared with `624e99a`. The separate `Hint-mascot` development checkout still points to `624e99a`. The December 11 mobile output was copied into a temporary iOS project. It was not installed. The review checkout fails its own clean-source check because it still contains uncommitted files. That check is distinct from the successful web build.

The deck changed after the previous review. The latest manifest shows 78 approved, zero failed and zero pending. I checked 78 distinct JPEG hashes, 944 × 1659 pixels each, with 22 Major Arcana and 14 each of Cups, Pentacles, Swords and Wands. Every final matches its latest proof byte for byte. The previous 14 differences have cleared. I reviewed the contact sheet at overview size. Individual symbols have not all been independently verified at full size.

**Zero of 78** new files match the corresponding Classic faces in the reviewed source or temporary mobile output. The names match, making a controlled replacement practical. The new set is roughly 74 MiB compared with about 32 MiB for the existing Classic directory. Those disk sizes do not measure an App Store download. Preserve the old design until testing verifies the new one. Check the Fool, Lovers, Wheel of Fortune, Death, Judgement, Seven of Cups, an Ace and court cards at full size and inside a seven-card spread. Verify all 78 mappings and reversed orientation, reopened History, Daily and receipt output.

## Unfinished and intentionally hidden scope

The Rooms catalog contains 28 definitions. Two are closed by default. Of the 26 remaining entries, seven lead to live destinations, one is a preview and 18 have no destination. The count describes directory entries, not the number of capabilities in the whole app. Some spreads already exist inside Tarot.

| State | Inventory | Recommended decision |
| --- | --- | --- |
| Live destinations | Ask Hint, Emotional Journal, Daily Draw, Tarot Room, Animal Tarot, Compatibility, Birth Chart | Keep these focused and remove broken paths. |
| Preview | Dreams shows example fragments and links to Journal. Deeper astrology report copy also identifies previews. | Keep previews behind an explicit choice. |
| Closed by default | Card Collection and Personalities | Keep closed unless the complete journey works. Remove orphan actions. |
| No separate destination | Tonight’s Mood, What You’re Avoiding, One Card, Relationship Spread, Draw Again, Relationship Energy, You & Them, Unfinished Feelings, Birth Chart Report, Moon Phase, Shadow Self, Future Self, Emotional Pattern, Energy Task, Meditation, Small Step Tonight, Clarity Report, Weekly Reflection | Do not make all 18 a launch requirement. Link to an existing flow only when it matches the promise. Otherwise keep the idea out of the main journey. |
| Account access | The local sign-in preview is disabled by default. A device session does not establish cross-device recovery. | Keep guest entry simple and explain what survives device loss. Prove recovery before promising a paid archive. |

## Risks to investigate before release

These are test cases, configuration limits and unanswered questions. A risk does not mean a defect was observed on an iPhone.

| Priority | Concern | Test and acceptance condition |
| --- | --- | --- |
| First | Future dates and empty history | Daily offers note controls across dates. The service rejects future dates, absent past assignments and expired unopened draws. Hide unsupported actions or keep dated drafts independently. Prevent endless Retry on impossible requests. |
| First | Local dates versus server midnight | The card day resets at midnight UTC. History clearing uses the phone’s local date. In Chicago and Taipei clear disposable records on both sides of the boundary. Old records must stay gone and genuinely new notes must remain accessible. |
| First | Lost reveal response | Interrupt the network after a reveal commits. Recover the identical card, award at most one credit and leave a sealed card closed when merely browsing Daily. |
| First | Lost device or expired credential | The service creates a device session with a 365-day expiry. Exercise revoked credentials, lost keychain access, storage failure and a new phone. Avoid replacing a reader with a blank identity silently. |
| First | Server cold start | An earlier browser observation showed a startup page for more than 90 seconds. Readiness polling is bounded to about two minutes. Measure fresh and returning visits after idle periods. Verify offline access, accurate status, no duplicate enrollment and no lost drafts. |
| First | Same-network tester limits | Source defaults are 10 enrollment attempts per network per hour and 200 globally per day. Wrong codes consume attempts. Confirm actual overrides, remaining invite slots and separate reviewer access. Do not stress production. |
| First | Hosting and records | Confirm database lifetime, migration state, backups and restore result. Verify an opened letter, journal, reading and profile survive restart. No account-specific expiration date was verified. |
| First | Provider availability | Confirm actual text, speech and transcription overrides. Check the dates below and test response structure, fallback, latency, voice quality, interruption, limits and cost before switching. |
| Before external testing | Archive limits | Ask stores up to 30 conversations and may drop old ones earlier under storage pressure. Local Tarot caps at 80 rows, local question history at 50 and local Daily at 2,000. Server list routes return up to 100 readings and 200 journal entries. Test beyond each limit, across owners. A capped list does not imply server deletion. Explain retention or provide access to older records. |
| Before external testing | Content quality | Compare actual short and long answers across repeated questions, different spreads, reversals and every supported language. Check specificity, consistency with drawn cards, unsupported certainty, sensitive topics and clearly labeled fallback. |
| Before external testing | Astrology and private links | Compare chart fixtures, DST and unknown birth times. Use two test identities. Check invite expiry, withdrawal, duplicate acceptance, link opening after install and deletion by either person. |
| Before external testing | iPhone interaction | Test keyboard lag, long press and magnifier, badge overlap, scroll, focus, first flip, card selection, mascot placement and thermal load. These are reported concerns, not confirmed regressions in this build. |
| Before external testing | Offline, sleep and interrupted voice | Deny then allow permissions. Dictate for over 45 seconds, pause, switch audio output, take an interruption, background and reconnect. Require one preserved question and no doubled response. |
| Before external testing | Visual and native sharing | Test small and large devices, both themes, large text, VoiceOver, Reduce Motion, star clearance, five languages and long names. Export seven cards, cancel, deny Photos, grant permission, save and reopen. Check that private text is shared only as intended. |
| Before public release | Support and privacy | Compare actual data flows with privacy copy, native declarations, and service consent. Test withdrawal, history deletion, retained profile, account support, deletion by request and open invitations. Verify public support and privacy destinations on device. |
| Before public release | Operations | Record build, error category, timing and completion without questions, voice, birth data or private journal text. Confirm a real failure produces an actionable alert. Exercise rollback and support handoff. |

### Provider deadlines

The checked-in defaults are in `render.yaml` and `artifacts/api-server/src/lib/openaiConfig.ts`. Actual production overrides are unknown. [OpenAI’s published shutdown schedule](https://developers.openai.com/api/docs/deprecations) lists January 6, 2027 for the configured speech model, January 14 for the dated GPT-4o mini snapshot, and February 26 for the configured transcription alias. Verify how the unversioned text alias resolves. Confirm a tested replacement before each applicable date. These dates concern the app’s API dependencies, independently of the model selected for development.

## Commercial plan and sequence

**First, ship a trustworthy free reading.** Preserve the core experience of a daily letter, deliberate reveal, guided question, Tarot reading, follow-up and a receipt the reader can reopen or share. Resolve the six findings, integrate the deck, prepare one clean revision, and run the same signed binary through fresh install and upgrade. Avoid expanding the room list during this step.

**Second, observe actual use.** Measure entry to completed reading, time to first value, failed saves, fallback frequency, successful reopens, shares that lead to first readings and next-day and seven-day return. Track outcomes by build and anonymous cohort within the reader’s privacy choices. Exclude personal content from metrics. Existing optional event hooks do not prove that a production collector receives usable events.

**Third, validate one paid promise.** My recommendation is an optional deeper follow-up and a weekly reflection based on readings the person chose to keep. Test whether readers want that before building additional rooms. Keep access to the reader’s existing notes independent of an upgrade. Define the free limit, actual benefit, price and whether ongoing value justifies a subscription.

| Milestone | Evidence required to move on |
| --- | --- |
| Private beta | A new tester can enter, reveal once, save a note, complete a reading, recover after restart and share. An upgrading tester retains records. No unresolved reproducible loss of access to saved work. |
| Paid pilot | Verify successful and cancelled purchases, pending purchases, repeated callbacks, a reinstall, restore, refunds, expiration, offline access rules and support resolution. Match every paid state against the correct reader. |
| Meaningful revenue | Measure trial or offer acceptance, net receipts, renewals, refunds, churn and support load. Compare paid and free usage costs including failed requests and retries. |
| 9 to 10 | Multiple cohorts keep returning and paying. Net receipts cover variable service and support costs as well as acquisition. More growth does not increase failures or undermine contribution. No unverified sales estimate earns this score. |

For each cohort calculate net receipts after store deductions and refunds, then subtract text, speech, transcription, astrology, incremental hosting, support and acquisition costs. Include free users served to acquire those payers. Track high-usage readers separately. No sales, cost ledger, cohort data or production analytics dashboard was supplied for this audit.

## Evidence and limits

* Rechecked the combined v3 patch against the review copy. The previous full run recorded 1,845 frontend tests in 182 files and 21 script checks. The previous mobile web copy matched all 568 assets. The signed binary remains unverified. See [the candidate log](demo-verification-2026-12-11.md) and [phone checklist](iphone-candidate.md). Artwork counts in the earlier log have been superseded.
* This pass ran 156 backend unit tests in 13 files and the backend TypeScript check successfully. Five new diagnostic expectations exposed the first five findings. The diagnostics used simulated HTTP, a rendered directory, real score functions and the real daily service with a simulated database. They are separate from the recorded suite. The source was left unchanged.
* No browser or phone run was claimed. Earlier WebKit coverage used a different build. The previous local server could not bind, and the native build encountered a package sandbox restriction. Canvas, gestures, actual microphone, device storage, share sheets, physical display, hosted database and purchase behavior need their own evidence.
* Scope included the app routes, feature flags, active reading and profile flows, service routes, server defaults, iOS project, candidate assets, prior QA records, storage behavior and the Classic remake. No source review can rule out all glitches. No changes were made to production, paid services or the user’s original checkout.

