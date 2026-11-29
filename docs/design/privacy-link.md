# Privacy link and theme toggle (frontend / X in-app browser)

Scope: frontend and X in-app browser work in `apps/web`. Not EW domain content.

## History

Decided by Geno on Nov 29, 2026. Earlier the same day HOME carried a right-edge vertical tab
whose position was computed from the theme toggle, and every other page carried a floating link
revealed at the bottom by `IntersectionObserver`. The theme toggle itself ran an obstacle-dodging
placement engine. On phones these layers fought each other and the page visibly shook (see
"Why it shook" below), so Geno asked for a cleaned-up, stable version instead of more features.

## Decisions (final)

1. **HOME: the privacy link sits at the end of the hero spectrum block, in normal flow.** No
   floating, no measured position, no peek animation. Final placement; no more repositioning.
2. **Style.** IBM Plex Mono, uppercase, 16px (two steps up the 12 / 14 / 16px scale from the old
   12px link), light drop shadow, 🇺🇸 before the word, 44px tap target, visible focus ring.
   - Dark theme: soft amber `#f5b94a`, weight 700.
   - Light theme: Nardo gray pushed to a deep blue-tinted gray-black `#33383f`, extra-fat 900
     (Plex Mono tops out at 700, so a 0.45px text stroke adds the extra weight).
   - Both pass WCAG AA against their page backgrounds.
3. **Every other page: the same link, in normal flow, after the page content.** Below it sits a
   fixed `--chrome-reserve` (safe area + 168px on phones, 32px at 768px and wider), so X's URL
   pill and post card never cover it once you reach the end of the page.
4. **The dark/light switch is always visible and tappable.** It is pinned by CSS alone to the
   right end of the header row (`top: safe-area + 7px`, `right: safe-area + 14px`), 44px tall,
   on every page and screen size. The header reserves room for it so nothing sits underneath.
   No script measures or moves it.

## Why it shook

`components/toggle-placement-dom.ts` re-ran a placement search on every scroll, visual-viewport
resize/scroll (Safari and X's URL bar showing or hiding), body DOM mutation and
`ResizeObserver` tick, then moved the toggle with a 240ms `transform` transition. On a phone the
toggle could jump hundreds of pixels down the page and back (for example `translate3d(0, 624px,
0)` then `translate3d(0, 48px, 0)` on RELAY) while you scrolled. The HOME tab watched the toggle
with its own `ResizeObserver` and repositioned too, and it peeked on every `touchmove`. On inner
pages the URL bar resize (~80px) was larger than the reveal hysteresis (40/60px), so the floating
link popped in and out at the bottom. All of that is removed; positions now come from CSS layout
only.
