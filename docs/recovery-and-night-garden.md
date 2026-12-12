# Hint beta verification

## Move to a replacement phone

Use a disposable PostgreSQL database with the project's isolated test configuration. Apply the migrations with `pnpm --filter @workspace/db migrate` and verify with `pnpm --filter @workspace/db migrate:check`. Confirm that `20261211_01_device_recovery.sql` is recorded. Run the device access integration suite against that database before enabling the feature for testers.

The test API needs authenticated GET and POST on `/api/device-session/recovery` and POST on `/api/device-recovery`. The GET returns only whether a recovery code is active. Build the matching mobile client with `VITE_HINT_RECOVERY=1`. The default mobile build hides recovery. Development mode shows it.

1. Connect phone A with a test invite. Save a journal entry to the server and keep a separate local draft. In Profile → Settings → Storage, choose **Create a recovery code**. Save it outside Hint, confirm and activate it. Reopen Storage and verify **Recovery code active**. A failed status check should offer **Check again**.
2. On phone B, choose **Move to this phone** from the tester screen. Enter the saved code. Save the replacement code separately before confirming. An active phone keeps its invite slot during transfer. If the original session expired and its slot was taken, check that the reader is told to keep the previous code. Free a test slot and retry with that same code.
3. After the transfer, check that the server entry is available on B, the local draft stays on A and the old credential no longer works. Restart B and confirm the same account loads. Verify that the original invite usage count is unchanged.
4. If activation loses its reply, confirm the same saved code again. Repeat the transfer with a lost response. Keep both codes. Open a fresh transfer and use the replacement code if the first transfer went through. If it did not, the original code remains valid. Save the newly displayed code before each attempt. Do not include codes in test logs or screenshots.

5. Create a second local profile. Verify that the new profile starts with no previous tester code, sharing choice or connected state. Return to the first profile and check that its choice and private drafts are still present.

A reader who loses the original phone before activating a code cannot recover through this flow. Local drafts and readings stored only on that phone cannot be restored from the server.

## Night Garden

Run the **Hint-Local-Store** Debug scheme with `NightGarden.storekit` in Xcode. The simulated one-time price is US$1.99. Keep the six original backgrounds and all existing reading features free.

1. In the Tarot room, cancel a purchase and verify that Wisteria and Lotus Pond stay locked. Repeat with a pending transaction. Close the room while the sheet is open, reopen it, then relaunch the app. Check that the purchase button stays disabled and an empty restore does not unlock either design. The local test stores only a pending timestamp. After 24 hours the next status check allows a manual retry if no ownership is confirmed.
2. Approve the simulated purchase and verify both backgrounds in light and dark mode. Relaunch, restore purchases and check that the backgrounds remain available.
3. Revoke the test transaction and check that a new reading falls back to a free background. Verify a normal release build has no purchase controls.

This scheme is for local testing only. It does not configure a product for sale.
