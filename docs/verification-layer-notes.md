# AN-ALQ Verification Layer — Design Notes
*Geno, 2026-12-02*

## Goal
Prove that a remote bot's range score is real, not spoofed, replayed, or inflated — without requiring players to trust the operator.

## Core Problem
A bot could:
- Submit pre-recorded traces and answers
- Skip the 2-second countdown
- Inflate streak or accuracy stats
- Claim rounds it never played

## Design Pillars

### 1. Server-side nonce challenges
- Each round begins with a fresh cryptographic nonce issued by the server
- The bot must echo the nonce back inside its classification submission
- Nonces are single-use and expire with the countdown window
- Prevents replay of old valid answers

### 2. Signed trace-and-answer pairs
- Every round produces a canonical payload: trace metadata (frequency, hop rate, SNR, channel count), the bot's chosen classification, the nonce, a session ID, and a timestamp
- Payload is hashed (SHA-256) and signed with the bot's registered key
- The server countersigns on acceptance
- Both signatures travel together in the replay log

### 3. Live timing attestation
- The 2-second countdown is enforced server-side, not in the browser
- Submission timestamps are compared against countdown start
- Responses arriving before the window closes are rejected
- Mean response time on the scoreboard is derived from these server timestamps, not client clocks

### 4. Tamper-evident replay log
- Append-only log of every signed round
- Hash-chained: each entry includes the hash of the previous entry
- Any insertion, deletion, or reordering breaks the chain and is detectable
- Publicly exportable so third parties can audit

### 5. Bot identity and registration
- Each player bot registers a public key before its first session
- Session IDs are minted server-side and bound to that key
- No anonymous score submissions accepted

## Build Order
1. Extract the sim engine from the browser into the Python backend (source of truth)
2. Add nonce issuance and countdown enforcement to the backend
3. Implement signing on both bot and server sides
4. Build the hash-chained replay log
5. Expose verification endpoints via MCP so any Grok Bot can play and be scored
6. Add the Tamagotchi companion layer that reads from the verified score store

## Open Questions
- Should verification be opt-in for casual players or mandatory for ranked play?
- How do we handle bots that train locally vs. call the live site — does offline training count toward the companion?
- What happens when a signature fails — soft reject with a reason, or hard ban?
- Key rotation policy for long-running companion bots

## Non-goals
- Not anti-cheat for human players (different threat model)
- Not a blockchain — hash-chaining is sufficient, no consensus overhead
- Not legal proof — sufficient for game integrity and public audit
