# Historical evidence and reproduction tools

Historical QA reports retain their measurements, failures, skips, source identities and asset provenance. Machine-specific home and checkout locations in public copies use `<local-home>` and `<repository>` placeholders. These placeholders describe the original run; they are not current executable paths. Original evidence is retained separately, and existing Git history is preserved.

Historical branch names, human credits, generation provenance, donor hashes and required technical identifiers remain accurate. A historical passing test is not evidence that the current revision or a physical device passed.

Artwork reproduction helpers resolve their optional `sharp` and `@playwright/test` dependencies through normal Node package resolution. They are not application build steps. Run them only in a disposable copy with the retained inputs available. Set `HINT_ART_ORIGINAL`, `HINT_ART_POSE_SHEET` or `HINT_ART_CLEAN_SOURCE` when the helper requests that input. No private machine path is embedded in these public helpers. Existing approved artwork is unchanged.

New test output, local coordination, recovery packages, credentials and private documents must remain outside the distributable tree. Follow CONTRIBUTING.md for current verification and synchronization.
