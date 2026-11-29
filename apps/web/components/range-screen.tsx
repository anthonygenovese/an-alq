// SPDX-License-Identifier: MIT
"use client";

import dynamic from "next/dynamic";
import { useLayoutEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RangeIntro } from "./range-intro";
import { introReplayRequested, rangeIntroSeen, shouldPlayIntro } from "../lib/range-intro";

const RangeTrainer = dynamic(() => import("@an-alq/sim/range").then((mod) => mod.RangeTrainer), {
  ssr: false,
  loading: () => <p className="page-fallback">Opening the range…</p>,
});

export function RangeScreen() {
  const params = useSearchParams();
  const [hold, setHold] = useState(true);
  const [play, setPlay] = useState(false);

  useLayoutEffect(() => {
    const replay = introReplayRequested(window.location.search);
    if (shouldPlayIntro(rangeIntroSeen(), replay)) setPlay(true);
    else setHold(false);
  }, []);

  return (
    <>
      <RangeTrainer nodeId={params.get("node")} waterfallHold={hold} />
      {play ? (
        <RangeIntro
          onLive={() => {
            setHold(false);
            setPlay(false);
          }}
        />
      ) : null}
    </>
  );
}
