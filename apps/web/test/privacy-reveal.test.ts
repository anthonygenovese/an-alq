// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import {
  PRIVACY_HIDE_BEYOND_PX,
  PRIVACY_SHOW_WITHIN_PX,
  bottomRootMargin,
  isHomeRoute,
  nextPrivacyVisibility,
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

test("HOME has no floating privacy control", () => {
  assert.equal(isHomeRoute("/"), true);
  for (const route of ["/range", "/relay", "/tiers", "/map", "/privacy", null]) {
    assert.equal(isHomeRoute(route), false);
  }
});
