# Official MCP Registry (`com.bitcoinmidnight/btc-craps-agent`)

Remote listing metadata lives in [`../server.json`](../server.json). The registry hosts metadata only; the live server is `https://mcp.bitcoinmidnight.com/mcp`.

Publisher CLI (Windows): `%USERPROFILE%\tools\mcp-publisher\mcp-publisher.exe`

## One-time domain proof

Domain namespace uses **`bitcoinmidnight.com` apex**, not `mcp.bitcoinmidnight.com`.

We generated an Ed25519 proof pair. **Public** proof (safe to commit):

- HTTP: [`web/public/.well-known/mcp-registry-auth`](../../web/public/.well-known/mcp-registry-auth)
- Regenerate (rotates keys): `node scripts/generate-registry-domain-proof.mjs` from `agent-mcp/`

**Private** login material is written only under `agent-mcp/.registry/` (gitignored), including `login-commands.ps1`.

Pick **one** verification method:

### A — DNS (recommended on Cloudflare)

1. Open `agent-mcp/.registry/CLOUDFLARE_DNS.txt` after running the generate script.
2. Cloudflare → **DNS** → zone `bitcoinmidnight.com` → **TXT**, Name **`@`**, paste the `v=MCPv1; ...` value.
3. Confirm: `nslookup -type=TXT bitcoinmidnight.com`
4. Run the **DNS** block in `.registry/login-commands.ps1` (from this machine only; do not commit).

### B — HTTP

1. Deploy the main site so the proof is live:
   ```powershell
   cd D:\BTC_Craps\web
   npm run deploy
   ```
2. Verify (matches registry fetch):
   ```powershell
   curl -sS -o - -w "`n%{http_code}`n" -H "Accept: text/plain" -A "mcp-registry/1.0" https://bitcoinmidnight.com/.well-known/mcp-registry-auth
   ```
   Expect **200** and a single line `v=MCPv1; ...` (no HTML).
3. Uncomment/run the **HTTP** `login` line in `.registry/login-commands.ps1`.

## Publish and update

After `mcp-publisher login` succeeds:

```powershell
cd D:\BTC_Craps\agent-mcp
& "$env:USERPROFILE\tools\mcp-publisher\mcp-publisher.exe" validate
& "$env:USERPROFILE\tools\mcp-publisher\mcp-publisher.exe" publish
```

Bump `version` in `server.json` for each new release (versions are immutable).

Check listing:

```powershell
curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=bitcoinmidnight"
```

Docs: [Registry quickstart](https://modelcontextprotocol.io/registry/quickstart) · [Remote servers](https://modelcontextprotocol.io/registry/remote-servers) · [Authentication](https://modelcontextprotocol.io/registry/authentication)

## Glama connector claim

You published as **`com.bitcoinmidnight/...`**, so Glama also accepts **domain** proof on **`bitcoinmidnight.com`** (covers the registry namespace). Use either path:

| Method | URL / record | Deploy |
|--------|----------------|--------|
| **Domain (recommended)** | `https://bitcoinmidnight.com/.well-known/glama.json` | `cd web` → `npm run deploy` |
| **Endpoint** | `https://mcp.bitcoinmidnight.com/mcp/.well-known/glama.json` | `cd agent-mcp` → `npm run deploy:mcp` |

Same JSON in `web/public/.well-known/glama.json` and `glamaConnectorClaim` in `worker/src/index.ts`. Update both if Glama issues a new token.

```powershell
curl.exe -sS https://bitcoinmidnight.com/.well-known/glama.json
curl.exe -sS -I https://mcp.bitcoinmidnight.com/mcp/.well-known/glama.json
```

### Glama claim still failing?

1. **Copy the claim token from the Glama panel character-for-character.** If it is not `glama_claim_zdslBaHVqhrfaniVicxsjiG86tt5mhZ0`, update `glamaConnectorClaim` in `agent-mcp/worker/src/index.ts`, `web/worker/src/wellKnown.ts`, and `web/public/.well-known/glama.json`, then redeploy **both** workers.
2. You published **`com.bitcoinmidnight/btc-craps-agent`** on the official registry. In Glama, prefer **Your domain** → verify **`bitcoinmidnight.com`** (namespace domain), not only the `mcp.` host. Use **Check** on `https://bitcoinmidnight.com/.well-known/glama.json` after Bitcap allowlist + `web` deploy.
3. **Endpoint** proof (if Glama shows it): `https://mcp.bitcoinmidnight.com/mcp/.well-known/glama.json` and mirror `https://mcp.bitcoinmidnight.com/.well-known/glama.json` (both served after `deploy:mcp`). GET and HEAD must be **200**.
4. **DNS fallback:** Glama panel → domain → **`_glama-claim.bitcoinmidnight.com` TXT** (no HTTP / Bitcap).
5. **Registry listing:** After hourly import, claim the **registry** row (`com.bitcoinmidnight/...`) if that is separate from a manually submitted connector.
6. Confirm locally:
   ```powershell
   curl.exe -sS https://bitcoinmidnight.com/.well-known/glama.json
   curl.exe -sS -I https://mcp.bitcoinmidnight.com/mcp/.well-known/glama.json
   curl.exe -sS https://mcp.bitcoinmidnight.com/.well-known/glama.json
   ```