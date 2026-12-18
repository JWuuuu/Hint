# Today balance

Branch `job/today-balance-1218` starts at `fabedaf510458d5e53c7443e03929f7b969d949d`. Native verification is blocked.

## Layout

Only `artifacts/hint/src/modules/home/components/home-dashboard.css` changes the app. The iOS rules apply at widths of 375–599 pt and heights above 667 pt, excluding regular iPad layouts and all iPhone SE sizes. Today uses the available height inside its existing dock clearance. The check-in and Your spaces keep their natural heights. The hero and energy rows each take half the surplus.

The hero reserves one sixth of the total surplus for the top of the copy. The sealed and revealed cards can grow by that amount up to 18 pt in height, preserving their proportions and the edge next to the text. Large text retains the existing card and text wrapping rules. When content fills the page, the extra tracks are designed to collapse to zero. The page retains its existing scrolling and bottom padding.

## Verification

* Workspace type checks passed with Node 24.23.0 and pnpm 11.5.0.
* All 2,593 app tests passed across 218 files. The test environment reported canvas warnings.
* The mobile build passed. The iOS asset check matched all 776 files after copying the bundle.
* Both `simctl` and Xcode reported CoreSimulator connection refused (error 61). With cached dependencies and worktree-local caches, Xcode also failed during Swift package resolution with `sandbox_apply: Operation not permitted`. No native build ran on a device.

## Gap from the bottom of Your spaces to the top of the dock

| Simulator | Before (pt) | After (pt) |
| --- | --- | --- |
| iPhone 17 Pro Max | Unmeasured | Unmeasured |
| iPhone 16 | Unmeasured | Unmeasured |
| iPhone SE (3rd generation) | Unmeasured | Unmeasured |

The brief's approximate 130 pt gap is a reported symptom. No screenshots were captured. The 24 before and after captures in light and dark, sealed and revealed, remain outstanding in `docs/today-balance/`. Native checks for offline status, largest text, clipping, overlap and pixel equality on SE and full screens are also pending.
