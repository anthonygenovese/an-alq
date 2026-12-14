# clearance/

Signed Red Team clearance records for the maglev trust gate. **Schema PROVISIONAL.**
See [docs/MAGLEV.md](../docs/MAGLEV.md) and [docs/MAGLEV_ANCHORING.md](../docs/MAGLEV_ANCHORING.md).

- `manifests/`: covered-file manifest per card.
- `records/<card>/`: append-only signed records (created by Red Team's signing flow).
- `batches/`: signed anchor batches (v1.1, planning only).
- `allowed_signers`: the pinned Red Team public key. Ships empty, so every card is grounded.
