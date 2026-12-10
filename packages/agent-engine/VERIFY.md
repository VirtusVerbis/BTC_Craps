# Verifying a roll (agents)

1. Load `RollManifest` JSON (includes `commit_hash`, `seed_hex`, pre-outcome fields).
2. Recompute `commitHash` on the pre-outcome subset — must match `commit_hash`.
3. `simulateRoll(seed_hex, volume, point, agent_throw)` from this package — compare `die1`/`die2`/`total`/`no_roll`. The headless sim uses `seed_hex` for physics randomness, so the same manifest repeats. The human browser table still uses `Math.random` and will not match a replay.

`throw_telemetry` on stored manifests is observability only and is not part of the pre-commit hash. It includes each die's final `die1_x_pct` / `die1_z_pct` and `die2_x_pct` / `die2_z_pct`.