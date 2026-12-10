# Upload API_KEY_PEPPER to Cloudflare Workers (production).
# Wrangler never prints bound secrets in deploy output — use `wrangler secret list` to confirm the name exists.
param(
  [ValidateSet('production', 'local')]
  [string]$Env = 'production'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$config = Join-Path $root 'worker/wrangler.toml'

if ($env:API_KEY_PEPPER) {
  $pepper = $env:API_KEY_PEPPER
  Write-Host "Using API_KEY_PEPPER from environment (length $($pepper.Length))."
} else {
  $file = Join-Path $root '.dev.vars'
  if (Test-Path $file) {
    foreach ($line in Get-Content $file) {
      if ($line -match '^\s*API_KEY_PEPPER\s*=\s*(.+)\s*$') {
        $pepper = $Matches[1].Trim().Trim('"').Trim("'")
        Write-Host "Using API_KEY_PEPPER from .dev.vars (length $($pepper.Length))."
        break
      }
    }
  }
}

if (-not $pepper) {
  Write-Host @"
No pepper found. Choose one:

  A) Keep existing production agents (registered before pepper secret):
     Use the same value the worker used: dev-pepper
     `$env:API_KEY_PEPPER = 'dev-pepper'

  B) New deploy / rotation (invalidates all existing API keys):
     `$pepper = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
     `$env:API_KEY_PEPPER = `$pepper
     Save `$pepper in your password manager — it cannot be read back from Cloudflare.

Then re-run: .\scripts\set-api-key-pepper.ps1
"@
  exit 1
}

if ($Env -eq 'production') {
  $pepper | npx wrangler secret put API_KEY_PEPPER --config $config --env production
} else {
  $pepper | npx wrangler secret put API_KEY_PEPPER --config $config
}

Write-Host 'Listing secrets (names only):'
if ($Env -eq 'production') {
  npx wrangler secret list --config $config --env production
} else {
  npx wrangler secret list --config $config
}

Write-Host 'Done. Probe register:'
Write-Host '  Invoke-RestMethod https://mcp.bitcoinmidnight.com/api/register -Method POST -ContentType application/json -Body ''{"display_name":"pepper_ok"}'''