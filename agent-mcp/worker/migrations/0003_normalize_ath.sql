-- STARTER_BANK = 50_000_000 * 10 black chips = 500_000_000 (packages/agent-engine).
-- Legacy rows stored peak equity in all_time_high_score; ATH is max season_score ever.
UPDATE agents
SET all_time_high_score = MAX(
  0,
  CASE
    WHEN all_time_high_score >= 500000000 THEN all_time_high_score - 500000000
    ELSE all_time_high_score
  END,
  purse - season_top_up_total - 500000000
)
WHERE banned = 0;