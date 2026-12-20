# Tarot question step, round 5

Commit `667675e0` on `job/tarot-question-1218` follows `a1e95320`. The changes cover the question step, its prompt translations and its tests.

## Restoring a question

On relaunch, an exact match for any of the six prompts in English, Chinese, Spanish, Japanese or Korean centres that card in the current language. The writing line shows its placeholder. Turning the hand and pressing Next sends the new centre. Other saved text stays editable. The saved session format is unchanged.

During the same visit, Back still preserves a typed or dictated question even if it matches a prompt verbatim. After relaunch an exact match counts as borrowed because the saved text has no source field.

## Headline

The centred card determines the headline on entry, during a turn, after Back and on restore. Decision uses the choice headline. Truth uses the general line because it has no theme headline. Draft keywords no longer determine the title.

## Verification

* Library, API and app type checks passed under Node 24. All 2,623 app tests passed across 218 files. Coverage includes a relaunch through the session writer, previous-build records from all five languages, a one-character mismatch, sending after a turn and headline changes during drag.
* All 30 prompt translations match their original card and language in `a1e95320`. The copied Tarot bundle contains all 30 strings independently of the active language pack.
* The mobile build and Capacitor copy to `artifacts/hint/ios/App/App/public` passed. All 775 files matched. Bundle SHA-256 `cfe3b9bb1dbe2feaf1fa440b99b52c06978fd8974fc11bda26cc31ac6698549c`.
* No Simulator, device or browser was run. The manager handles native capture.
