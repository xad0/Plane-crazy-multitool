# Phone sizes: follow the real window (design)

## Intent
The Android app should lay itself out correctly on any phone, foldable or window size, not only on a full-screen phone.

## What main already does (checked, not changed)
Safe-area padding on all four sides (`.app`), a Playwright suite over 11 touch sizes and 3 desktop sizes, em-based scaling, old WebView fallbacks, keyboard-aware bottom menu.

## Gaps found
1. In the Android app the layout is measured from `window.screen`, not the window, so split-screen, foldable half-screens and freeform windows get the layout of the full screen.
2. The base font size uses `vmin`, which shrinks when the on-screen keyboard opens in landscape, so the whole UI resizes while typing.

## Goals
- Layout (phone/desktop, portrait/landscape) follows the actual window size in the app.
- The keyboard opening never changes the layout shape or the base font size.
- One pure, unit-tested function decides the "settled" window size.

## Non-goals / anti-goals
- No change to the desktop shell, tiling, or tool screens.
- No new settings. Nothing that makes the keyboard case regress (the earlier reason for using `screen`).

## Approaches considered
- A: keep `screen`, add split-screen special cases. Rejected: fragile, never knows the real window.
- B (chosen): measure the window; while a field has focus and only the height shrank, keep the last settled size.
- C: Android-native window-size plugin. Rejected: more native code to maintain for the same result.

## Design
- `settleSize(prev, now, typing)` in `lib/layout.ts`: if typing and the width is unchanged and the height shrank, return `prev`; otherwise `now`.
- `measure()` uses window size (also in the app) via `settleSize`; `portrait` comes from the settled width/height.
- The app sets `--base` (px) on `.app` from the settled size, using the same curve as today; `phone.css` reads `var(--base)` with the old `vmin` formula as fallback.
- Tests: unit tests for `settleSize` and the base-size curve; Playwright test that opening the keyboard (height shrink with a focused field) in landscape keeps the font size and shape.
- Bump version 2.4.3 (mobile/package.json and the Settings version test) so the Android release goes out on merge.
