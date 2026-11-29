# Privacy link design (frontend / X in-app browser)

Scope: this covers frontend and X in-app browser work in `apps/web`. It is not about EW domain
content.

Decided by Geno on Nov 29, 2026, after testing the site inside X's in-app browser on an iPhone.

## Why

X's in-app browser floats its own chrome over the bottom of the page: a `vercel.app` URL pill
(about 60px) and, when expanded, a post card with the poster and action icons (about 200px with
the pill). The old footer `PRIVACY` link sat half-hidden behind that pill on HOME, RANGE, RELAY,
TIERS and MAP, and HOME showed `PRIVACY` twice (the home page's own footer link plus the global
footer). X does not let us pad around its chrome, so we design for it: X never gets to cover our
privacy link.

## Decisions

1. **HOME is a locked, non-scrolling business-card screen.** It fits one viewport. The 🇺🇸 Privacy
   link is always visible in its fixed spot above X's bottom bar. Every other page scrolls
   normally.
2. **On HOME the link pulses when the screen is nudged.** A thumb drag (`touchmove`, or a wheel /
   attempted scroll on desktop) replays the small-to-big bump (scale 0.85 → 1.08 → 1.0) so it is
   clear something is pinned to the bottom. It reacts to touch drag only, not phone shake or
   device motion, so it will not fire from pocket motion. At most one pulse every ~600ms. Passive
   listeners only, so taps are never blocked. No pulse under `prefers-reduced-motion`.
3. **Privacy is intentionally quiet after landing.** The home card explains where you are and asks
   you to enter the node, so the link does not need to be prominent.
4. **Inside nodes and other pages the link reveals at the very bottom.** When the end of the page
   comes within ~40px of the viewport it pops in with the same bump (opacity 0 → 1, scale
   0.85 → 1.08 → 1.0, ~360ms, springy ease). It hides again past ~60px (hysteresis, so it does
   not flicker at one threshold) with a quick ~120ms fade to scale 0.9. Scrolling up and down near
   the bottom makes it appear and disappear. It may cover a little of the last text; that is
   intended, it is how you notice it. Each page is its own size, so experiment per page before
   settling final placement.

## Style

- One privacy link per page, rendered once in the root layout (`components/privacy-link.tsx`).
- No box: no border, no panel background. A light floating text link.
- IBM Plex Mono, uppercase, 12px, ~0.12em tracking, weight 600 (a little bolder than the old
  footer), primary text colour (4.5:1 or better in both themes).
- Legibility halo from the page background instead of a box:
  `text-shadow: 0 0 6px var(--bg), 0 0 12px var(--bg)`. Works in dark and light themes.
- Offset above X's chrome: `bottom: calc(env(safe-area-inset-bottom) + 168px)` on phones, clear of
  a 160px simulated bar; 32px at 768px and wider. `viewport-fit=cover` is set so
  `env(safe-area-inset-*)` is real on iPhone.
- Left-aligned to the 24px content gutter, away from X's centred URL pill.
- 44×44px minimum tap target and a visible focus ring. Hidden with opacity and
  `pointer-events: none`, never `display: none`, and forced visible on `:focus-visible`, so
  keyboard users can always reach it.
- The 🇺🇸 is `aria-hidden`; the accessible name is "Privacy". It is a real `<a href="/privacy">`.
- `prefers-reduced-motion`: fade only, no scale, no drag pulse.
- Revealed by a 1px sentinel at the end of the page through `IntersectionObserver`, with no
  scroll listener.
- HOME's cube overlapping the training-simulation disclaimer is kept as is. On short phones
  (667px tall) the HOME type, spacing and cube scale with the viewport height instead of
  scrolling.
