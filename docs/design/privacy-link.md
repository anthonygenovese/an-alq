# Privacy link

The site has one Privacy link. It is the footer link in `apps/web/app/layout.tsx`
(`<footer className="site-footer">`, `href="/privacy"`). Every page, including HOME, RANGE,
MAP, TIERS, RELAY, and a node detail on the skill map, gets that link from the root layout
and from nowhere else.

Do not add a second link in `VariantFrame`, on a page, or as a floating control. The home
card's footer used to render its own Privacy link under the body copy, and a later change
replaced the site footer with a floating link. Both of those are duplicates. The footer link
stays where it is.

The footer's bottom padding includes `env(safe-area-inset-bottom)` so the link stays
tappable in mobile Safari and in-app browsers. `viewport-fit=cover` on the root layout is
what makes that inset real.
