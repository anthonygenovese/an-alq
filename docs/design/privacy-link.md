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
   2026 from three alternates (icon seal, signature line, edge tab). That HOME tab is the
   live reference and is not changed by later placement or motion work on other pages.
2. **On HOME the tab peeks when the screen is nudged.** A thumb drag (`touchmove`, or a wheel /
   attempted scroll on desktop) slides the tab out a few pixels and back, so it is clear something
   is pinned to the edge. Peeking replaces the earlier small-to-big bump on HOME only. It reacts
   to touch drag only, not phone shake or device motion, so it will not fire from pocket motion.
   At most one peek every ~600ms. Passive listeners only, so taps are never blocked. No peek
   animation under `prefers-reduced-motion`.
3. **Privacy is intentionally quiet after landing.** The home card explains where you are and asks
   you to enter the node, so the link does not need to be prominent.
4. **On RANGE, MAP, and TIERS the floating link reveals at the very bottom, 20px lower than the
   original 168px lift.** When the end of the page comes within ~40px of the viewport it enters
   with a subtle whip (a quick spin from about −240°, then a straight drop with a 1–2px settle,
   then a short damped pendulum hung from the top edge — 6°, −3°, 1.5°, 0 — like a trailing-wire
   antenna coming to plumb). About 850ms total, once per reveal, no loop. It hides again past
   ~60px (hysteresis) with a quick ~120ms fade. It may cover a little of the last text; that is
   intended. Final rest is perfectly upright (0°) so the text stays readable.
5. **On RELAY the link is in normal document flow, not floating.** It sits below the lowest card,
   always present, with about 20px of space above it and enough padding below to clear X's ~150px
   chrome when the page is scrolled to the end. No fixed positioning, no scroll-to-hide. The whip
   and trailing-wire settle play once the first time the link scrolls into view
   (`IntersectionObserver`, once). Still exactly one privacy control.
6. **On a node detail view (`/range?node=…`, opened from the map or from RANGE/TIERS) the link is
   a separate variant.** After the user scrolls down it sits 20px lower than the original floating
   default, enters with a crawling spin-gear motion (slow stepped rotation of ~45° with tiny
   downward steps), then drops straight down to land in the current viewport — fixed where the
   user is now, in the lower part of the visible screen, above X's ~150px chrome — not at the
   page bottom. Once per reveal, no loop. This is separate from the RANGE/MAP/TIERS bump and the
   RELAY inline link.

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
  the 24px content gutter, away from X's centred URL pill. On RANGE, MAP, TIERS, and node
  detail views the floating/viewport link is 20px lower than the original lift:
  `bottom: calc(env(safe-area-inset-bottom) + 150px)` on phones (about 20px lower than the original 168px lift, clear of X's ~150px chrome); 12px at 768px and wider. HOME
  still uses the original `--privacy-lift` (168px / 32px) for locked-card padding. On RELAY the
  same typography sits in document flow, left-aligned to the 24px gutter, with bottom padding
  of about 158px plus the safe area so it clears X's chrome at the end of the page.
- `viewport-fit=cover` is set so `env(safe-area-inset-*)` is real on iPhone.
- Visible focus ring. Hidden with opacity and `pointer-events: none`, never `display: none`, and
  forced visible on `:focus-visible`, so keyboard users can always reach it. On HOME the tab
  slides fully out on focus.
- The 🇺🇸 is `aria-hidden`; the accessible name is "Privacy". It is a real `<a href="/privacy">`.
- `prefers-reduced-motion`: fade only (no whip, no pendulum, no gear crawl, no scale, no drag
  pulse). On HOME, no peek animation.
- Motions are CSS `@keyframes` only. The whip/pendulum and the node gear-crawl are 850ms and
  800ms. Transform-origin for the whip is the top center (hung from above); the node crawl
  rotates about the center. Flag and text move together.
- RANGE, MAP, and TIERS are revealed by a 1px sentinel at the end of the page through
  `IntersectionObserver`, with no scroll listener. RELAY observes the in-flow link once. A node
  detail view observes the site nav to know the user has scrolled down. HOME has no sentinel;
  the tab is always shown.
- HOME's cube overlapping the training-simulation disclaimer is kept as is. On short phones
  (667px tall) the HOME type, spacing and cube scale with the viewport height instead of
  scrolling.
