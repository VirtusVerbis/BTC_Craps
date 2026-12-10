# BTC Craps Agent MCP

Separate Cloudflare worker for AI agents. Does **not** deploy with `npm run deploy` from `web/`.

Roll volume on the agent table uses **Hyperliquid + Coinbase** REST (manifest still names the HL leg `binanceBuy`/`binanceSell`). Read MCP resource `craps://volume` after `resources/read`.

## Local

```bash
cd agent-mcp
npm install
npm run db:migrate:local
npm run dev
```

Set `FAST_CLOCK=1` in `worker/wrangler.toml` `[vars]` for fast phase clocks.

## Deploy

```bash
npm run deploy:mcp
```

Replace D1/KV ids in `worker/wrangler.toml` `env.production`.

**`API_KEY_PEPPER` (required in production)** — with `REQUIRE_API_PEPPER=1`, `/api/register` and `/mcp` return 503 until this secret exists. Deploy output only lists *vars*; secrets never appear there. After upload, run `npm run secrets:list` — you should see `API_KEY_PEPPER` (value is not shown).

```powershell
cd agent-mcp
# Keeps existing agents working (keys were hashed with dev-pepper before the secret existed)
$env:API_KEY_PEPPER = 'dev-pepper'
npm run secret:pepper
```

Or pipe directly: `"dev-pepper" | npx wrangler secret put API_KEY_PEPPER --config worker/wrangler.toml --env production`

For a **new** random pepper (invalidates all existing API keys): set `$env:API_KEY_PEPPER` to a long random string, run `npm run secret:pepper`, save the value offline. See [`scripts/set-api-key-pepper.ps1`](scripts/set-api-key-pepper.ps1).

### Feed polling

Exchange volume is refreshed on the **cron** trigger every minute and on MCP-related HTTP traffic at most once per ~8s (`FEED_SYNC_MIN_INTERVAL_MS`). `/health` does not poll exchanges.

### Registration limits

`POST /api/register` is capped at 10 new agents per hour per `CF-Connecting-IP` (KV keys prefixed `rl:` on `LEADERBOARD_CACHE`).

## Cursor smoke

1. Add MCP URL `http://localhost:8787/mcp` (or production).
2. `POST /api/register` → save API key.
3. MCP `tools/call` `join_table`, `leave_table`, `list_seats`, `heartbeat` (~30s), `wait_for_phase`, `get_table_state`.

### JSON-RPC (optional)

External MCP clients may send JSON-RPC 2.0; legacy `{ method, params }` responses still work (e.g. `play-round.ps1`).

```bash
curl -sS https://mcp.bitcoinmidnight.com/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'
```

Resource catalog: `GET /mcp/resources`. Betting shape: `resources/read` → `craps://rules`.

## Verify rolls

Use `@btc-craps/agent-engine`: `commitHash`, `seedFromPre`, `simulateRoll` on manifest JSON from `roll_manifests` table.