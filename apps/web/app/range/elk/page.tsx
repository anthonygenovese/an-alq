// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { ElkScreen } from "../../../components/elk-screen";

export const metadata: Metadata = {
  title: "Elk waterfall",
  description: "Synthetic ELK waterfall series. Ten scenarios. Illustrative sim units.",
};

export default function ElkPage() {
  return <ElkScreen />;
}
