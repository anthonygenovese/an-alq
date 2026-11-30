// SPDX-License-Identifier: MIT
"use client";

import { useEffect, useRef, useState } from "react";

/**
 * "No access" popup for the locked Lumber tab. Opens a beat after load and whenever the
 * reader scrolls down with the cutoff (#lumber-cutoff) in view; Close or Escape dismisses it. Message only:
 * no inputs, no unlock, no sign-in.
 */
export function RestrictedModal({ message, closeLabel }: { message: string; closeLabel: string }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), 1200);
    const cutoff = document.getElementById("lumber-cutoff");
    const reached = () => !!cutoff && cutoff.getBoundingClientRect().top < window.innerHeight;
    // Re-show whenever the reader scrolls down with the cutoff in view.
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > lastY && reached()) setOpen(true);
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    let observer: IntersectionObserver | null = null;
    if (cutoff && "IntersectionObserver" in window) {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) setOpen(true);
      });
      observer.observe(cutoff);
    }
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="restricted-modal" data-open={open ? "true" : "false"} hidden={!open}>
      <div className="restricted-modal-backdrop" onClick={() => setOpen(false)} />
      <div
        className="restricted-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="restricted-modal-title"
      >
        <p id="restricted-modal-title" className="restricted-modal-title">
          {message}
        </p>
        <button
          ref={closeRef}
          type="button"
          className="restricted-modal-close"
          onClick={() => setOpen(false)}
        >
          {closeLabel}
        </button>
      </div>
    </div>
  );
}
