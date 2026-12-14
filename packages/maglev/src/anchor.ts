// SPDX-License-Identifier: MIT
import { DEFAULT_ANCHOR_NETWORK, type AnchorNetwork, type ClearanceBatch } from "./schema.js";

/**
 * Anchoring backends sit behind one interface so another chain (Solana, for example) can be
 * added later without touching the batch format. v1.1 ships PLANNING ONLY: nothing here
 * builds a transaction, holds a key or wallet, or opens a network connection.
 */

export class NotImplementedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotImplementedError";
  }
}

export interface PayloadPlan {
  chain: string;
  network: AnchorNetwork;
  /** The bytes that would go into one OP_RETURN output. Hashes plus a short fixed tag. */
  payloadHex: string;
  byteLength: number;
}

export interface AnchorReceipt {
  chain: string;
  network: AnchorNetwork;
  txid: string;
}

export interface AnchorBackend {
  readonly chain: string;
  readonly network: AnchorNetwork;
  /** Pure: what would be published for this batch. */
  plan(batch: Pick<ClearanceBatch, "payload_hex">): PayloadPlan;
  /** Publishes the plan. Not implemented in v1.1. */
  broadcast(batch: Pick<ClearanceBatch, "payload_hex">): Promise<AnchorReceipt>;
}

export class BitcoinAnchorBackend implements AnchorBackend {
  readonly chain = "bitcoin";
  constructor(readonly network: AnchorNetwork = DEFAULT_ANCHOR_NETWORK) {}

  plan(batch: Pick<ClearanceBatch, "payload_hex">): PayloadPlan {
    return {
      chain: this.chain,
      network: this.network,
      payloadHex: batch.payload_hex,
      byteLength: batch.payload_hex.length / 2,
    };
  }

  broadcast(): Promise<AnchorReceipt> {
    return Promise.reject(
      new NotImplementedError(
        "Bitcoin broadcast is not implemented. v1.1 plans payloads only: no wallet, no keys, no network.",
      ),
    );
  }
}

export function createAnchorBackend(
  chain: string = "bitcoin",
  network: AnchorNetwork = DEFAULT_ANCHOR_NETWORK,
): AnchorBackend {
  if (chain === "bitcoin") return new BitcoinAnchorBackend(network);
  throw new NotImplementedError("no anchor backend for chain " + chain);
}
