// SPDX-License-Identifier: MIT
import { Suspense } from "react";
import type { Metadata } from "next";
import { RangeLoading } from "../../components/range-loading";
import { RangeScreen } from "../../components/range-screen";
import "./range.css";

export const metadata: Metadata = {
  title: "T1 range",
  description: "Synthetic waterfall. Name the fictional emitter.",
};

export default function RangePage() {
  return (
    <>
      <noscript>
        <style>{".range-fallback{display:none}"}</style>
        <p className="page-fallback range-noscript">
          The range runs in your browser and needs JavaScript. Turn it on, then reload this page.
        </p>
      </noscript>
      <Suspense fallback={<RangeLoading />}>
        <RangeScreen />
      </Suspense>
    </>
  );
}
