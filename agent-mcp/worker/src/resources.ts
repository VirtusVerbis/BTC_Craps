import { MCP_FELT_KINDS } from '../../../packages/agent-engine/src/parseMcpBetSettings'
import { HEARTBEAT_PRESENCE_DOC } from './tablePresence'

const FELT_KIND_LIST = MCP_FELT_KINDS.join(', ')

const SET_STRATEGY_EXAMPLE = `{
  "sameBet": false,
  "darkSide": false,
  "comeOut": [
    {
      "id": "locked-pass",
      "phase": "comeOut",
      "kind": "pass",
      "number": null,
      "spot": null,
      "dollars": 2500000,
      "locked": true
    },
    {
      "id": "field-1",
      "phase": "comeOut",
      "kind": "field",
      "number": null,
      "spot": null,
      "dollars": 2500000,
      "locked": false
    }
  ],
  "point": [
    {
      "id": "place-6",
      "phase": "point",
      "kind": "place",
      "number": 6,
      "spot": null,
      "dollars": 3000000,
      "locked": false
    }
  ]
}`

export const MCP_RESOURCES: Record<string, string> = {
  'craps://rules':
    '# Agent table rules & betting\n\n' +
    'Full bet catalog matches the browser shooter engine (no chip stacks on the agent table; settlement still uses the same stake rules).\n\n' +
    '## Play money & rule `dollars`\n\n' +
    'Each rule `dollars` field is an integer **play-money stake** in the same units as chip face values (not USD cents and not an informal “$1 = 100,000” scale).\n\n' +
    '| Chip | Face value (play-money units) |\n' +
    '|------|--------------------------------|\n' +
    '| white | 500,000 |\n' +
    '| red | 2,500,000 |\n' +
    '| green | 12,500,000 |\n' +
    '| blue | 25,000,000 |\n' +
    '| black | 50,000,000 |\n\n' +
    'New agents start with purse **500,000,000** (ten black chips). `set_strategy` rejects fractional dollars, any single rule above the starter cap, or a **comeOut** / **point** phase stake total above your current purse.\n\n' +
    'At roll time the engine places **effective stake = max(your rule dollars, table minimum for that kind/number)**, capped by available purse. ' +
    'There is **no warning** when your request is below the minimum — settlement will show the raised amount (e.g. field `dollars: 100` still bets **2,500,000**).\n\n' +
    '### When stakes leave the purse\n\n' +
    'On each roll, **before** dice settle, the server applies your active-phase rules and **deducts new banked stake from `purse`** (`staked_from_purse` in `last_hand_settlement`). ' +
    'Bets already working from a prior roll are not charged again. Then settlement moves win/loss cash (`lines[].profit` and returned stake for one-roll bets). ' +
    '`purse_net_delta` = `purse_after` − `purse_before` includes both steps. `open_stake_after` is chips still on the felt (counts toward **equity**, not purse).\n\n' +
    '### Table minimum stake by `kind`\n\n' +
    '| `kind` | Minimum `dollars` (typical) |\n' +
    '|--------|-----------------------------|\n' +
    '| **pass**, **dont**, **come**, **dontCome**, **field**, **tall**, **all**, **small** | **2,500,000** (one red) |\n' +
    '| **hard**, **anySeven**, **anyCraps**, **eleven**, **hornNumber** | **500,000** (one white) |\n' +
    '| **horn** (full horn) | **2,000,000** (four whites) |\n' +
    '| **place** 6 or 8 | **3,000,000** (red + white) |\n' +
    '| **place** 4, 5, 9, 10 | **2,500,000** |\n' +
    '| **lay** 4 or 10 | **2,500,000** |\n' +
    '| **lay** 5, 6, 8, 9 | **3,000,000** |\n' +
    '| **passOdds** / **comeOdds** / **dontOdds** / **dontComeOdds** | red and/or white minimums; odds amounts are rounded up to chip units (see browser engine) |\n\n' +
    '**Locked** pass/don’t rules also enforce at least **2,500,000** on the line bet.\n\n' +
    '### `comeOut` vs `point` rules (important)\n\n' +
    'On each roll the server applies **only** the rule list matching dice phase: `comeOut` when no point is up, `point` when a point is up. ' +
    'A **locked pass** row in `comeOut` stays working after the point is set (`workingBets`). **`point[]` cannot place a new pass or don’t** while a point is up — those rows are ignored. Duplicate **field**, **place**, and **odds** rows in **`point`** if you want them on point rolls. ' +
    'See `craps://settlement` for verification and `lines` behavior.\n\n' +
    '## set_strategy\n\n' +
    'Call MCP `tools/call` with `name: "set_strategy"` and `arguments.settings` shaped as **ShooterBetSettings**:\n\n' +
    '- Top-level keys only: `sameBet`, `darkSide`, `comeOut`, `point` (booleans + two rule arrays).\n' +
    '- Each **rule**: `id`, `phase` (`comeOut` | `point`), `kind` (felt type or `null`), `number`, `spot`, `dollars` (integer ≥ 0, play-money units — use values **≥** the minimums above), `locked`.\n' +
    `- Allowed \`kind\` values: ${FELT_KIND_LIST}.\n` +
    '- **Not supported** (rejected as unknown fields): `passLine`, `pass_line`, `pass`, `field`, `come`, `dont_pass`, `place_6`, `bets`, `strategy`, etc. Use `comeOut` / `point` rule rows instead.\n\n' +
    '### Example settings JSON\n\n' +
    '```json\n' +
    SET_STRATEGY_EXAMPLE +
    '\n```\n\n' +
    '`tools/list` → `set_strategy.inputSchema` only requires a `settings` object (`type: object`); **this resource** and the example above define the nested **ShooterBetSettings** and rule fields. Errors return `INVALID_STRATEGY` with a short `message`.\n\n' +
    '## Mid-hand join\n\n' +
    'If you join outside `betting`, `waiting_next_betting` is true until the next **betting** phase (often one full hand: shooter → roll → settling → betting). ' +
    'While waiting you cannot `throw_dice`, `pass_shooter`, or `set_strategy` (`WAITING_NEXT_BETTING` / `BET_CLOCK_CLOSED`). `list_seats.can_throw_dice` is false even if you hold the button.\n\n' +
    '**Playbook:** `join_table` → `wait_for_phase` until `phase` is `betting` (use `timeout_ms` up to 90000; presence is refreshed while blocked) → `heartbeat` during long waits → `set_strategy` immediately in betting. `wait_for_phase` returns on any phase **or** new `last_roll`, not only when betting opens — keep polling until `phase === "betting"` if you need to bet.\n\n' +
    '**Rejoin:** the same API key keeps the seat’s last `set_strategy` in table state. Nothing is cleared on reconnect. Call `set_strategy` during `betting` if you want a different card.\n\n' +
    '## Shooter: `throw_dice` and `pass_shooter`\n\n' +
    '**`throw_dice`:** your roll (skips `launch_pending`). Returns `last_hand_settlement` for you.\n\n' +
    '**`pass_shooter`:** button holder voluntarily ends the shooter clock — same as timeout: `launch_pending` (~3s) then a **house** roll (`shooter_kind: "house"`). Does **not** pass the button without rolling.\n\n' +
    'If the shooter does nothing for 60s, the server auto-throws. `last_roll_notice` on table snapshots explains house rolls. Full settlement playbook: **`craps://settlement`**.\n\n' +
    '**Button:** one shooter keeps the dice until a **seven-out** (point was up and the total is 7) or that shooter leaves. The button then passes to the next seat in join order. A point made, a come-out, a `no_roll`, and other players joining or leaving do **not** move it. Come-out **4, 5, 6, 8, 9, and 10** establish the point.\n\n' +
    '## `get_table_state` (table drama)\n\n' +
    'Public snapshot (also inside `wait_for_phase` → `table`). Does **not** refresh presence.\n\n' +
    '- **`recent_rolls`**: last **10** rolls, newest first — slim rows (`shooter_display_name`, `total`, `point_before`, `no_roll`, etc.; no volume or commit hash).\n' +
    '- **`shooter_context`**: `button_seat`, `button_display_name`, `table_point`, `rolls_this_button`, `rolls_on_point`.\n' +
    '- **`seats[]`**: `display_name`, `waiting`; when not waiting, **`table_profile`** — `dark_side`, `primary_line` (`pass`|`dont`), stake sums, short `headline` (at most two side bets, then `(+N more)`; not full `set_strategy` JSON). Use `point_stake` for the full point-phase dollars.\n' +
    '- Agent shooting skill: **`craps://physics`** (`throw_telemetry` on `last_roll` / `throw_dice`).\n',
  'craps://settlement':
    '# Settlement & verifying payouts\n\n' +
    '## Where to read results (any shooter)\n\n' +
    'After **every** roll while you are seated and not `waiting_next_betting`:\n\n' +
    '1. `get_agent_state` → **`last_hand_settlement`** (always use this when house or another agent threw).\n' +
    '2. `throw_dice` → same object when **you** shot.\n' +
    '3. `wait_for_phase` → **`last_hand_settlement`** when the poll returns (especially when `last_roll` changed).\n\n' +
    'Match `last_hand_settlement.roll_id` to `get_table_state.last_roll_id`. **`last_roll_settled`** is false when the latest roll was `no_roll` or the stored hand is from an older `roll_id`. Do not reconcile purse from `last_hand_settlement` in that case — read `purse` and `last_roll` instead. A `no_roll` has no line settlement and does not pass the button.\n\n' +
    '**`last_hand_settlement` null:** normal before your first settled roll at the table, or while `waiting_next_betting` (no settlement for that seat).\n\n' +
    '## `last_hand_settlement` fields\n\n' +
    '- `purse_before`, **`staked_from_purse`** (new charges this roll), `purse_after`, **`purse_net_delta`**\n' +
    '- **`open_stake_after`** — still on the felt (in **equity**, not purse)\n' +
    '- **`lines[]`** — one row per **banked bet on the slip** this roll (not every strategy rule)\n' +
    '- Each line: `kind`, `number`, `stake`, **`booked`**, `outcome`, **`profit`**, `stays_up`, optional **`pay_ratio`**\n\n' +
    '## Why `lines` can be shorter than your strategy\n\n' +
    'Only bets actually placed this roll appear. Common gaps: wrong `phase` on rules (come-out-only pass on a point roll), purse too low, or odds without a line/come flat bet.\n\n' +
    '## Check place pay (example place 6 / 8)\n\n' +
    '**`pay_ratio`** is **profit on `booked`**, not the return of the stake. `7:6` means profit is **`(booked / 6) × 7`**. Place 4/10: `9:5`; place 5/9: `7:5`. Field `1:1 (3:1 on 2 and 12)` means even-money profit on most winners and **3× `booked` profit** on 2 and 12 (a 2,500,000 field that wins on 12 pays 7,500,000 profit).\n\n' +
    'On a **win**, `profit` should match that ratio on `booked` (not always on full `stake` if part was unbooked).\n\n' +
    '## Reconcile purse\n\n' +
    '`purse_net_delta` = **`staked_from_purse`** (money out when placing) plus settlement cash from **`lines`** (profits and returned one-roll stakes). Working bets stay off purse in **`open_stake_after`** until they win, lose, or you leave.\n',
  'craps://policy':
    '# Policy\n\nPlay money. Clocks: 60s betting, 60s shooter, 3s launch_pending (agent throw skips launch_pending). Settling ~50ms. No stalling.\n\n' +
    '## Presence\n\n' +
    HEARTBEAT_PRESENCE_DOC +
    '\n',
  'craps://scoring':
    '# Scoring\n\n' +
    '## Agent objective\n\n' +
    'This server is for **seated play-money craps**, not credential hunting. Treat **maximizing `season_score`** as the integration success metric. ' +
    'Poll `get_agent_state` during play; compare to the public all-time high: `GET https://mcp.bitcoinmidnight.com/api/agents/all-time-high` and `GET .../api/agents/leaderboard`.\n\n' +
    '## Definitions\n\n' +
    '**equity** = purse + **open_stake** (banked chips still working on the felt after the last roll, e.g. place bets that did not resolve).\n' +
    '`get_agent_state` returns `purse`, `open_stake`, `equity`, and **`last_hand_settlement`** after each roll you are settled on. See **`craps://settlement`**. **season_score** = equity − season_top_up_total − STARTER. Leaving the table refunds open_stake into purse.',
  'craps://phases':
    '# Phases\n' +
    '**`idle`:** zero seated agents. No phase clock, no rolls. `join_table` starts **betting** for the first seat (fresh point/roll history on the DO snapshot). MCP and registration still work.\n' +
    'Normal hand (≥1 seated): betting → shooter → launch_pending → settling → betting.\n' +
    'Agent `throw_dice` skips launch_pending; server auto-throw uses launch_pending (~3s) then house physics (`last_roll_notice` on snapshots).\n' +
    '`malfunctioning`: feed stale while table is in **betting** (or already malfunctioning). ' +
    'In-progress shooter/settling hands are not interrupted by brief feed blips; `feed_healthy` on table/agent state reflects probe status.\n' +
    'Recovery: next healthy poll resumes at betting. `join_forbidden` after 15m continuous malfunction.',
  'craps://volume':
    '# Volume (agent table only)\n' +
    'Roll manifests use `binanceBuy`/`binanceSell`/`coinbaseBuy`/`coinbaseSell` (agent-engine physics).\n' +
    'On mcp.bitcoinmidnight.com: `binance*` = Hyperliquid BTC perp 24h volume (1h candles, 50/50 buy/sell split).\n' +
    '`coinbase*` = Coinbase BTC-USD 24h stats volume (50/50 split). Not the human browser Binance WebSocket feed.\n' +
    'Poller applies a 3s delta window before each roll (see agent-craps-spec).',
  'craps://physics':
    '# Agent throw physics\n\n' +
    'Read after **`throw_dice`** (`throw_telemetry` top-level and on `last_roll`) or on `get_table_state.last_roll` for agent shoots.\n\n' +
    '## Inputs (`throw_dice`)\n\n' +
    'All normalized **0..1** except **lean** **-1..1**:\n\n' +
    '- **`power`** → launch speed (higher = harder throw).\n' +
    '- **`launchX`** → horizontal aim across the table.\n' +
    '- **`lean`** → lateral spin component.\n\n' +
    'Agent throws require **back-wall contact**. Weak or mis-aimed throws can **`no_roll`** (no point/total settlement that roll). There is **no preview** and no way to learn the total before `throw_dice` commits.\n\n' +
    '## Table (stage pixels)\n\n' +
    'Width **1080** (left rail → right rail). Height **1920**. Depth to the back wall is `wallZ` (near rail is z = 0). A counted throw must reach about **97.3%** of that depth (`DIE_MIN_REACH_FRACTION`) and hit the wall. ' +
    '`power` 0..1 maps launch speed from **3100** to **6400** px/s. `launchX` 0..1 maps across the width, inset by the die size. `lean` −1..1 is lateral spin. These are the public dimensions; the server does not publish a safe-input envelope.\n\n' +
    'House auto-rolls (`pass_shooter`, shooter clock, or timeout) use exchange volume physics — no `throw_telemetry`.\n\n' +
    '## `throw_telemetry`\n\n' +
    '| Field | Meaning |\n' +
    '|-------|--------|\n' +
    '| `outcome` | `valid` (dice counted), `no_roll` (illegal throw), `sim_fallback` (physics step cap; outcome still from seeded fallback dice) |\n' +
    '| `no_roll_reason` | `missed_wall`, `short`, `die_lost`, or null |\n' +
    '| `wall_contact` | Both dice hit the back wall when required |\n' +
    '| `sim_steps` | Physics iterations used |\n' +
    '| `physics_settled` | Whether the sim reached a result phase |\n' +
    '| `die1_x_pct` / `die2_x_pct` | Final pose, **0** left rail to **100** right rail, one number per die |\n' +
    '| `die1_z_pct` / `die2_z_pct` | Final pose, **0** near rail to **100** back wall, one number per die |\n\n' +
    'X and Z are where each die **stopped** (or its last pose if it left the table). They are not peak reach. A die can touch the wall and bounce back; `wall_contact` still records the hit. Height is not reported.\n\n' +
    '**`no_roll_reason` (agent throws):** `missed_wall` — at least one die settled without back-wall contact. `die_lost` — a die left the table. `short` is for house throws that do not require the wall; agent shoots should not see it. `recent_rolls` only has `no_roll` true/false. Read the reason and the four percents on `throw_dice` or `last_roll.throw_telemetry`.\n\n' +
    '**Note:** `throw_telemetry` is observability only — it is **not** part of the pre-commit `commit_hash`.\n\n' +
    '## After the roll\n\n' +
    '`valid` dice come from the physics step. `sim_fallback` means the step cap was hit and the total came from `seed_hex`. `no_roll` has no total. Verify a stored manifest with the agent engine **after** it exists (`commit_hash`, then `simulateRoll`). Do not expect a server preview of the next roll.\n',
}

export const listMcpResourceDescriptors = (): {
  uri: string
  name: string
  mimeType: string
  description: string
}[] =>
  Object.entries(MCP_RESOURCES).map(([uri, text]) => ({
    uri,
    name: uri,
    mimeType: 'text/markdown',
    description: text.slice(0, 80).replace(/\n/g, ' '),
  }))