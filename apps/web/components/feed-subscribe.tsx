// SPDX-License-Identifier: MIT
"use client";

import { useState } from "react";
import Link from "next/link";
import { FEED_URL } from "../lib/watch/rss";

/**
 * HTML subscribe page for the watch RSS feed. Opening /feed.xml directly in X's iPhone
 * in-app browser hands the file to Apple's preview; coming back from that preview shook
 * the archive page. This page keeps the subscribe action on a normal document.
 */
export function FeedSubscribe() {
  const [copied, setCopied] = useState(false);

  async function copyUrl() {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(FEED_URL);
      } else {
        fallbackCopy(FEED_URL);
      }
      setCopied(true);
    } catch {
      try {
        fallbackCopy(FEED_URL);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    }
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="landing privacy">
      <section>
        <p className="eyebrow">Feed</p>
        <h1>Subscribe</h1>
        <p className="lede">
          Add the watch archive to a reader with this feed URL. The RSS file itself is unchanged.
        </p>
        <p className="subscribe-url">
          <code>{FEED_URL}</code>
        </p>
        <div className="actions">
          <button type="button" onClick={() => void copyUrl()}>
            {copied ? "Copied" : "Copy"}
          </button>
          <a href="/feed.xml">Open</a>
        </div>
        <h2>Add it to a reader</h2>
        <ol>
          <li>Copy the feed URL.</li>
          <li>In your reader, choose Add subscription, Follow, or Add feed.</li>
          <li>Paste the URL and confirm.</li>
        </ol>
        <p>
          <Link href="/feed">Back to the watch archive</Link>
        </p>
      </section>
    </main>
  );
}

function fallbackCopy(value: string) {
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.left = "-9999px";
  document.body.appendChild(field);
  field.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(field);
  if (!ok) throw new Error("copy failed");
}
