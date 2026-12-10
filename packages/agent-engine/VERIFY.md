# Verifying a roll (agents)

1. Load `RollManifest` JSON (includes `commit_hash`, `seed_hex`, pre-outcome fields).
2. Recompute `commitHash` on the pre-outcome subset — must match `commit_hash`.
3. `simulateRoll(seed_hex, volume, point, agent_throw)` from this package — compare `die1`/`die2`/`total`.