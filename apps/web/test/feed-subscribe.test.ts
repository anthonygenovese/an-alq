// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { FEED_URL, SITE_URL } from "../lib/watch/rss.ts";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function read(rel: string): string {
  return readFileSync(path.join(repo, rel), "utf8");
}

test("the public feed URL is the site RSS file", () => {
  assert.equal(FEED_URL, `${SITE_URL}/feed.xml`);
  assert.equal(FEED_URL, "https://an-alq.com/feed.xml");
});

test("the Feed RSS button opens the HTML subscribe page, not the XML file", () => {
  const screen = read("apps/web/components/feed-screen.tsx");
  assert.match(screen, /className="watch-rss"[^>]*href="\/feed\/subscribe"/);
  assert.doesNotMatch(screen, /className="watch-rss"[^>]*href="\/feed\.xml"/);
});

test("the subscribe page offers Copy and Open, and Open still points at /feed.xml", () => {
  const page = read("apps/web/components/feed-subscribe.tsx");
  assert.match(page, />\s*\{copied \? "Copied" : "Copy"\}\s*</);
  assert.match(page, /<a href="\/feed\.xml">Open<\/a>/);
  assert.match(page, /Copy the feed URL/);
});

test("the /feed.xml route, content type, and autodiscovery stay in place", () => {
  const route = read("apps/web/app/feed.xml/route.ts");
  assert.match(route, /"Content-Type": "application\/rss\+xml; charset=utf-8"/);
  assert.match(route, /export function GET\(\)/);
  const feedPage = read("apps/web/app/feed/page.tsx");
  assert.match(
    feedPage,
    /alternates:\s*\{\s*types:\s*\{\s*"application\/rss\+xml":\s*"\/feed\.xml"/,
  );
  const subscribePage = read("apps/web/app/feed/subscribe/page.tsx");
  assert.match(
    subscribePage,
    /alternates:\s*\{\s*types:\s*\{\s*"application\/rss\+xml":\s*"\/feed\.xml"/,
  );
});
