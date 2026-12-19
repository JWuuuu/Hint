# Spread picker · December 19, 2026

Branch `job/spread-picker-1219` starts at `fabedaf5`. The server and contract are in `f5e71d58`. The device picker, translations and agreement tests are in `2160d76f`. Revert the device change before the contract change because it uses the contract types.

## Class mapping

| Question class | Cue | Spread |
| --- | --- | --- |
| pastLove | An ex, breakup, no contact or reunion | reconciliation |
| feelings | Feelings for a specific person or mixed romantic signals | trueHeart |
| couple | How a romantic pair works together | relationship |
| newLove | Love or a partner yet to arrive | futureLover |
| attraction | Romantic luck or general attraction | peachBlossom |
| quick | One sign or a short yes/no without a more specific topic | single |
| work | Jobs and working life | three |
| money | Finances and saving | three |
| study | School and exams | three |
| decision | Choices and directions | three |
| timing | When to act | three |
| self | Feelings about oneself and avoidance | three |
| plan | Progress of a project or plan | three |
| general | Open questions or no clear match | three |

An explicit one-card request takes priority. A specific topic otherwise comes before a short yes/no. “Should I text him?” gets one card. “Will my ex come back?” gets Reconciliation. The suggested question about thinking of one person uses True Heart. A pronoun alone is insufficient.

## Three Card because no closer spread exists

These are the fixed test questions with no dedicated spread, grouped by their English wording. Each row also runs in Simplified Chinese, Spanish, Japanese and Korean.

| Topic | Questions |
| --- | --- |
| Work | What should I know before my next job move? · Sometimes I feel stuck at work |
| Decision | Which path is better for me now? · Where should I live? |
| Self | What am I avoiding emotionally? |
| Timing | Is now the right time to act? |
| Perspective | What is the honest thing I am missing? |
| Money | How can I save money? |
| Study | How can I prepare for my next exam? |
| Plan | Is my plan on track? |

Additional checks that stay on Three Card cover the following questions.

* What about the other option?
* Is my ex-boss hiring?
* What does this text mean?
* Why am I getting mixed signals from the antenna?
* How does my brother feel about me?
* 这种复合材料适合我的设计吗？
* Was that the right time to talk to her?
* How can I help her with the interview?
* Will my business partner and I agree?
* Why is my manager sending mixed signals at work?
* Should I go? Should I stay?
* ¿Dónde está el próximo examen?

## Compatibility and limits

Old apps can omit language. The server then infers the language from the question. New apps keep the device result when a legacy response lacks a class, the request fails or the 4.5-second device deadline expires. The existing source label distinguishes a local recommendation. The server checks both class and spread and uses localized explanations without answering the question. A non-romantic classification can veto a romantic guess.

The API builds independently from the app. Keep both phrase lists aligned with the agreement tests. Phrases cannot resolve every ambiguous or mixed-topic question. Unrecognized wording defaults to Three Card. No changes to layouts, reading prompts, or manual spread availability.

## Verification

* Library, app and API type checks passed. The production API build passed.
* All 2,708 app tests passed, including 90 fixed questions (18 per language), all six suggestions in each language, reason parity, legacy replies and timeout handling.
* All 15 recommendation route tests passed through Express with simulated provider replies. No live provider or device run.
* The API run without listener files passed 304 tests with 6 skipped. The full API run reported 304 passed, 1 failed, 182 skipped and 10 listener errors. Nine setup hooks and one test timed out after the sandbox denied listening on 127.0.0.1 with EPERM. The separate production provenance run also failed on listener startup. Full verification still needs a socket-enabled run of `pnpm --filter @workspace/api-server test`.
