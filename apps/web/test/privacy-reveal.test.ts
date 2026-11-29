// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import {
  PRIVACY_HIDE_BEYOND_PX,
  PRIVACY_SHOW_WITHIN_PX,
  bottomRootMargin,
  homeTabChromeReserve,
  homeTabTop,
  isPinnedRoute,
  nextPrivacyVisibility,
  privacyPlacement,
  pulseAllowed,
} from "../lib/privacy-reveal.ts";

test("reveal window is narrow and has hysteresis", () => {
  assert.ok(PRIVACY_SHOW_WITHIN_PX >= 40 && PRIVACY_SHOW_WITHIN_PX < PRIVACY_HIDE_BEYOND_PX);
  assert.ok(PRIVACY_HIDE_BEYOND_PX <= 60);
});

test("root margin only extends the viewport downward", () => {
  assert.equal(bottomRootMargin(40), "0px 0px 40px 0px");
  assert.equal(bottomRootMargin(-5), "0px 0px 0px 0px");
});

test("show band only turns the link on, hide band only turns it off", () => {
  assert.equal(nextPrivacyVisibility(false, { band: "show", intersecting: true }), true);
  assert.equal(nextPrivacyVisibility(true, { band: "show", intersecting: false }), true);
  assert.equal(nextPrivacyVisibility(true, { band: "hide", intersecting: true }), true);
  assert.equal(nextPrivacyVisibility(false, { band: "hide", intersecting: true }), false);
  assert.equal(nextPrivacyVisibility(true, { band: "hide", intersecting: false }), false);
});

test("drag pulse is throttled to one per 600ms", () => {
  assert.equal(pulseAllowed(1000, null), true);
  assert.equal(pulseAllowed(1500, 1000), false);
  assert.equal(pulseAllowed(1600, 1000), true);
});

test("only HOME pins the link", () => {
  assert.equal(isPinnedRoute("/"), true);
  for (const route of ["/range", "/relay", "/tiers", "/map", "/privacy", null]) {
    assert.equal(isPinnedRoute(route), false);
  }
});

test("HOME tab sits just above the footer when there is room below the toggle", () => {
  assert.equal(
    homeTabTop({ viewportHeight: 844, tabHeight: 110, toggleBottom: 404, footerTop: 552 }),
    426,
  );
});

test("HOME tab sits just below the toggle when the footer box starts a little earlier", () => {
  // Footer padding can lift .lv-foot above the disclaimer text, making "just above the
  // footer" overlap the 16px gap; clamp to minTop instead of jumping down into the chrome band.
  assert.equal(
    homeTabTop({ viewportHeight: 844, tabHeight: 110, toggleBottom: 404, footerTop: 535 }),
    420,
  );
});

test("HOME tab sits just below the toggle when the footer gap is too tight", () => {
  // 375x667 light: toggle can sit at 356, leaving little room above the footer.
  // Clamp to minTop (372). Tab bottom is 482, still above the 168px chrome reserve (499).
  assert.equal(
    homeTabTop({ viewportHeight: 667, tabHeight: 110, toggleBottom: 356, footerTop: 385 }),
    372,
  );
});

test("HOME tab stays below a high toggle and above the footer on a short phone", () => {
  assert.equal(
    homeTabTop({ viewportHeight: 667, tabHeight: 110, toggleBottom: 162, footerTop: 385 }),
    259,
  );
});

test("HOME tab never sits in the chrome reserve, even if the toggle is low", () => {
  const top = homeTabTop({
    viewportHeight: 667,
    tabHeight: 110,
    toggleBottom: 500,
    footerTop: 385,
  });
  assert.equal(top, 389);
  assert.ok(top + 110 <= 667 - 168);
});

test("desktop chrome reserve is the 32px lift", () => {
  assert.equal(homeTabChromeReserve(390), 168);
  assert.equal(homeTabChromeReserve(768), 32);
});

test("privacy placement is derived from the route alone, the same on every visit", () => {
  // HOME -> node -> HOME -> ... must always land HOME on the inline link, never a leftover.
  const visits = ["/", "/map", "/", "/range", "/", "/relay", "/", "/tiers", "/"];
  const placements = visits.map((path) => privacyPlacement(path));
  assert.deepEqual(placements, [
    "inline",
    "float",
    "inline",
    "float",
    "inline",
    "float",
    "inline",
    "float",
    "inline",
  ]);
  assert.equal(privacyPlacement(null), "float");
  assert.equal(privacyPlacement("/privacy"), "float");
});
