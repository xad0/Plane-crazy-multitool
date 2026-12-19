# Phone sizes Implementation Plan

**Goal:** Layout and base font follow the real window, and ignore the on-screen keyboard.
**Architecture:** Pure helpers in `web/src/lib/layout.ts`; `measure()` uses the window size through `settleSize`; the settled short side sets `--base` on `:root`, read by `phone.css`.
**Tech Stack:** React, TypeScript, Vitest, Playwright.
**Spec:** docs/superpowers/specs/2026-12-18-phone-sizes-design.md

## Global Constraints
- Desktop shell unchanged. Base font curve unchanged: max(12, min(3.4% of short side, min(21, 15.5 + max(0, short-456)*.012))) px.
- Version 2.4.3 in mobile/package.json and the Settings version test.

## Review Focus
- Keyboard opens in landscape with a focused field: shape and font size stay.
- Keyboard closes while the field keeps focus: size updates.
- Split-screen/narrow window in the app: window width decides the layout.

### Task 1: Pure helpers
**Files:** Modify `web/src/lib/layout.ts`, `web/src/lib/layout.test.ts`
**Produces:** `type Size = { width: number; height: number }`; `settleSize(prev: Size | undefined, now: Size, typing: boolean): Size`; `baseFontPx(shortSide: number): number`.
- [ ] Tests: typing + same width + shorter height returns prev; typing + height grew returns now; not typing returns now; no prev returns now; width change returns now. `baseFontPx(320)=12`, `baseFontPx(456)≈15.5`, `baseFontPx(800)=21`.
- [ ] Implement, run `npx vitest run`.

### Task 2: Wire into the app
**Files:** Modify `web/src/lib/layout.ts` (`measure`, `useShellState`), `web/src/phone.css`
- [ ] `measure()` uses window size via `settleSize`; `sync()` sets `--base` on `document.documentElement`.
- [ ] `phone.css` font-size reads `var(--base, <old formula>)`.
- [ ] Playwright test: landscape 844x390, focus a field, resize to 844x200: `.app` stays landscape and its font size is unchanged.

### Task 3: Version and verify
**Files:** `mobile/package.json`, `web/tests/responsive.spec.ts`
- [ ] Bump to 2.4.3 in both; run `npx tsc -b`, `npx vitest run`, `npx playwright test`.
