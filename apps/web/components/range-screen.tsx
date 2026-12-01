// SPDX-License-Identifier: MIT
"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { RangeLoading } from "./range-loading";

const RangeTrainer = dynamic(() => import("@an-alq/sim/range").then((mod) => mod.RangeTrainer), {
  ssr: false,
  loading: () => <RangeLoading />,
});

export function RangeScreen() {
  const params = useSearchParams();
  return (
    // .range-route scopes the phone layout in app/range/range.css to this page only.
    <div className="range-route">
      <RangeTrainer nodeId={params.get("node")} />
    </div>
  );
}
