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

1. **HOME is a locked, non-scrolling business-card screen, and has no privacy control.** It fits
   one viewport. As of Nov 29, 2026, HOME has no floating privacy link and no edge tab. Privacy
   is reachable from every other page, which still uses the scroll-to-bottom bump link. History,
   briefly: the first draft pinned a left-aligned 🇺🇸 PRIVACY text link above X's bottom bar on
   HOME; then a right-edge vertical tab that peeked on thumb drag was tried (chosen from three
   alternates: icon seal, signature line, edge tab). Geno asked for the tab to be removed the
   same day ("edging on everything"), and it was not replaced with the earlier pinned bottom
   link. HOME stays locked, with no scroll, and the cube overlapping the training-simulation
   disclaimer is unchanged.
2. **Privacy is intentionally quiet after landing.** The home card explains where you are and asks
   you to enter the node. There is no privacy control on that first screen.
3. **Inside nodes and other pages the link reveals at the very bottom.** When the end of the page
   comes within ~40px of the viewport it pops in with the bump (opacity 0 → 1, scale
   0.85 → 1.08 → 1.0, ~360ms, springy ease). It hides again past ~60px (hysteresis, so it does
   not flicker at one threshold) with a quick ~120ms fade to scale 0.9. Scrolling up and down near
   the bottom makes it appear and disappear. It may cover a little of the last text; that is
   intended, it is how you notice it. Each page is its own size, so experiment per page before
   settling final placement.

## Style

- One privacy link per scrolling page, rendered from the root layout (`components/privacy-link.tsx`).
  HOME renders none.
- No box: no border, no panel background. A light floating text link, IBM Plex Mono, uppercase,
  12px, ~0.12em tracking, weight 600, primary text colour, with a background-colour halo:
  `text-shadow: 0 0 6px var(--bg), 0 0 12px var(--bg)`. Works in dark and light themes.
- Left-aligned to the 24px content gutter, away from X's centred URL pill. Offset above X's
  chrome: `bottom: calc(env(safe-area-inset-bottom) + 168px)` on phones, clear of a 160px
  simulated bar; 32px at 768px and wider.
- `viewport-fit=cover` is set so `env(safe-area-inset-*)` is real on iPhone.
- 44×44px minimum tap target and a visible focus ring. Hidden with opacity and
  `pointer-events: none`, never `display: none`, and forced visible on `:focus-visible`, so
  keyboard users can always reach it.
- The 🇺🇸 is `aria-hidden`; the accessible name is "Privacy". It is a real `<a href="/privacy">`.
- `prefers-reduced-motion`: fade only, no scale.
- Revealed by a 1px sentinel at the end of the page through `IntersectionObserver`, with no
  scroll listener.
- HOME's cube overlapping the training-simulation disclaimer is kept as is. On short phones
  (667px tall) the HOME type, spacing and cube scale with the viewport height instead of
  scrolling.
