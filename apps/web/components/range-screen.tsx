// SPDX-License-Identifier: MIT
"use client";

import dynamic from "next/dynamic";
import { useLayoutEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RangeIntro } from "./range-intro";
import {
  introReplayRequested,
  rangeIntroSeen,
  rangeWaterfallHeld,
  shouldPlayIntro,
} from "../lib/range-intro";

const RangeTrainer = dynamic(() => import("@an-alq/sim/range").then((mod) => mod.RangeTrainer), {
  ssr: false,
  loading: () => <p className="page-fallback range-fallback">Opening the range…</p>,
});

export function RangeScreen() {
  const params = useSearchParams();
  const [hold, setHold] = useState(false);
  const [play, setPlay] = useState(false);

  useLayoutEffect(() => {
    const replay = introReplayRequested(window.location.search);
    const seen = rangeIntroSeen();
    // The spectrogram starts on the first paint. This keeps it running for a first
    // visit, a repeat visit, and ?intro=1.
    setHold(rangeWaterfallHeld({ seen, replay }));
    if (shouldPlayIntro(seen, replay)) setPlay(true);
  }, []);

  return (
    <>
      <RangeTrainer nodeId={params.get("node")} waterfallHold={hold} />
      {play ? <RangeIntro onLive={() => setPlay(false)} /> : null}
    </>
  );
}
