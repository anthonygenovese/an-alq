// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { TuneScreen } from "../../components/tune-screen";

export const metadata: Metadata = {
  title: "Tune",
  description: "Piano tuner. Microphone audio stays on this device.",
};

export default function TunePage() {
  return <TuneScreen />;
}
