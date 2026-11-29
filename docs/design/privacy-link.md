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

1. **HOME is a locked, non-scrolling business-card screen, with a right-edge vertical tab.** It
   fits one viewport. The 🇺🇸 Privacy control is a slim vertical tab on the right edge, mid-low
   (between the theme toggle and the disclaimer), tucked a few pixels at rest. Every other page
   scrolls normally and uses the bottom bump link. Geno chose this HOME presentation on Nov 29,
   2026 from three alternates (icon seal, signature line, edge tab). The first shipped draft
   pinned a left-aligned 🇺🇸 PRIVACY text link above X's bottom bar; that treatment remains on
   every page except HOME.
2. **On HOME the tab peeks when the screen is nudged.** A thumb drag (`touchmove`, or a wheel /
   attempted scroll on desktop) slides the tab out a few pixels and back, so it is clear something
   is pinned to the edge. Peeking replaces the earlier small-to-big bump on HOME only. It reacts
   to touch drag only, not phone shake or device motion, so it will not fire from pocket motion.
   At most one peek every ~600ms. Passive listeners only, so taps are never blocked. No peek
   animation under `prefers-reduced-motion`.
3. **Privacy is intentionally quiet after landing.** The home card explains where you are and asks
   you to enter the node, so the link does not need to be prominent.
4. **Inside nodes and other pages the link reveals at the very bottom.** When the end of the page
   comes within ~40px of the viewport it pops in with the bump (opacity 0 → 1, scale
   0.85 → 1.08 → 1.0, ~360ms, springy ease). It hides again past ~60px (hysteresis, so it does
   not flicker at one threshold) with a quick ~120ms fade to scale 0.9. Scrolling up and down near
   the bottom makes it appear and disappear. It may cover a little of the last text; that is
   intended, it is how you notice it. Each page is its own size, so experiment per page before
   settling final placement.

## Style

- One privacy link per page, rendered once in the root layout (`components/privacy-link.tsx`).
- On HOME: a slim right-edge tab. IBM Plex Mono, uppercase "PRIVACY" rotated 90° (reading up the
  edge), 11px, weight 600. The 🇺🇸 sits un-rotated at the top of the tab (a rotated flag would
  read as a badge on its side). Soft panel (`var(--bg-2)`) with a light `var(--line)` edge, no
  right border, so it reads as a tab rather than a floating word. Primary text colour (4.5:1 or
  better in both themes). 44×44px or taller tap target. Placement is computed so the tab sits
  below the floating DARK/LIGHT toggle and above X's chrome; it prefers the gap just above the
  disclaimer when that fits.
- On every other page: no box (no border, no panel background). A light floating text link, IBM
  Plex Mono, uppercase, 12px, ~0.12em tracking, weight 600, primary text colour, with a
  background-colour halo: `text-shadow: 0 0 6px var(--bg), 0 0 12px var(--bg)`. Left-aligned to
  the 24px content gutter, away from X's centred URL pill. Offset above X's chrome:
  `bottom: calc(env(safe-area-inset-bottom) + 168px)` on phones, clear of a 160px simulated bar;
  32px at 768px and wider.
- `viewport-fit=cover` is set so `env(safe-area-inset-*)` is real on iPhone.
- Visible focus ring. Hidden with opacity and `pointer-events: none`, never `display: none`, and
  forced visible on `:focus-visible`, so keyboard users can always reach it. On HOME the tab
  slides fully out on focus.
- The 🇺🇸 is `aria-hidden`; the accessible name is "Privacy". It is a real `<a href="/privacy">`.
- `prefers-reduced-motion`: on scrolling routes, fade only (no scale, no drag pulse). On HOME,
  no peek animation.
- Revealed by a 1px sentinel at the end of the page through `IntersectionObserver`, with no
  scroll listener. HOME has no sentinel; the tab is always shown.
- HOME's cube overlapping the training-simulation disclaimer is kept as is. On short phones
  (667px tall) the HOME type, spacing and cube scale with the viewport height instead of
  scrolling.
