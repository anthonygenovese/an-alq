// SPDX-License-Identifier: MIT
"use client";

import dynamic from "next/dynamic";

const ElkTrainer = dynamic(() => import("@an-alq/sim/elk").then((mod) => mod.ElkTrainer), {
  ssr: false,
  loading: () => <p className="page-fallback range-fallback">Opening the elk series…</p>,
});

export function ElkScreen() {
  return <ElkTrainer />;
}
