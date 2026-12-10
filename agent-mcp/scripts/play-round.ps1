# ~5 min agent MCP playtest against production
$ErrorActionPreference = "Continue"
$base = "https://mcp.bitcoinmidnight.com"
$mcp = "$base/mcp"
$playSeconds = 300
$log = [System.Collections.Generic.List[string]]::new()

function Log($msg) {
  $line = "[{0}] {1}" -f (Get-Date -Format "HH:mm:ss"), $msg
  $log.Add($line)
  Write-Host $line
}

function Invoke-Mcp($payload, $key) {
  $h = @{ "Content-Type" = "application/json" }
  if ($key) { $h["Authorization"] = "Bearer $key" }
  $json = $payload | ConvertTo-Json -Compress -Depth 15
  Invoke-RestMethod -Uri $mcp -Method POST -Headers $h -Body $json
}

function Call-Tool($key, $name, $arguments = @{}) {
  Invoke-Mcp @{ method = "tools/call"; params = @{ name = $name; arguments = $arguments } } $key
}

$scenarios = @{
  register           = $false
  resources_list     = $false
  resources_read     = @()
  join_table         = $false
  list_seats         = $false
  set_strategy       = $false
  set_strategy_error = $false
  heartbeat          = $false
  request_top_up     = $false
  wait_for_phase     = $false
  throw_dice         = $false
  pass_shooter       = $false
  get_table_state    = $false
  leaderboard        = $false
  leave_table        = $false
  phases_seen        = [System.Collections.Generic.HashSet[string]]::new()
  rolls_observed     = [System.Collections.Generic.List[string]]::new()
  tool_errors        = [System.Collections.Generic.List[string]]::new()
}

Log "=== BTC Craps MCP play session ($playSeconds s) ==="

try {
  $reg = Invoke-RestMethod -Uri "$base/api/register" -Method POST -ContentType "application/json" `
    -Body ('{"display_name":"RoundPlay_' + (Get-Random -Maximum 99999) + '"}')
  $key = $reg.api_key
  $agentId = $reg.agent_id
  $scenarios.register = $true
  Log "Registered agent $agentId"
} catch {
  Log "FATAL register: $_"
  exit 1
}

try {
  $rl = Invoke-Mcp @{ method = "resources/list" } $key
  $scenarios.resources_list = $true
  foreach ($r in $rl.resources) {
    $uri = $r.uri
    try {
      Invoke-Mcp @{ method = "resources/read"; params = @{ uri = $uri } } $key | Out-Null
      $scenarios.resources_read += $uri
    } catch { Log "resources/read $uri failed: $_" }
  }
  Log "Resources read: $($scenarios.resources_read -join ', ')"
} catch {
  Log "resources/list failed (may need auth): $_"
  try {
    $rl = Invoke-Mcp @{ method = "resources/list" } $null
    $scenarios.resources_list = $true
  } catch {}
}

$betSettings = @{
  sameBet  = $false
  darkSide = $false
  comeOut  = @(
    @{
      id = "locked-pass"; phase = "comeOut"; kind = "pass"; number = $null; spot = $null
      dollars = 5; locked = $true
    },
    @{
      id = "field-1"; phase = "comeOut"; kind = "field"; number = $null; spot = $null
      dollars = 5; locked = $false
    }
  )
  point = @(
    @{
      id = "place-6"; phase = "point"; kind = "place"; number = 6; spot = $null
      dollars = 12; locked = $false
    }
  )
}

$join = Call-Tool $key "join_table"
if ($join.result.ok) { $scenarios.join_table = $true; Log "join_table ok" }
else { Log "join_table: $($join.result | ConvertTo-Json -Compress)" }

$lastHb = [datetime]::MinValue
$lastRollId = $null
$end = (Get-Date).AddSeconds($playSeconds)

while ((Get-Date) -lt $end) {
  $remaining = [int]($end - (Get-Date)).TotalSeconds
  Log "--- tick (${remaining}s left) ---"

  try {
    $state = (Call-Tool $key "get_table_state").result
    $scenarios.get_table_state = $true
    $phase = [string]$state.phase
    [void]$scenarios.phases_seen.Add($phase)
    Log "phase=$phase point=$($state.point) join_forbidden=$($state.join_forbidden) last_roll=$($state.last_roll_id)"

    if ($state.last_roll_id -and $state.last_roll_id -ne $lastRollId) {
      $lastRollId = $state.last_roll_id
      $scenarios.rolls_observed.Add($lastRollId)
      Log "New roll observed: $lastRollId"
    }
  } catch {
    Log "get_table_state error: $_"
  }

  try {
    $roster = (Call-Tool $key "list_seats").result
    $scenarios.list_seats = $true
    $you = $roster.your_seat
    $canThrow = $false
    foreach ($s in $roster.seats) { if ($s.is_you) { $canThrow = $s.can_throw_dice } }
    Log "list_seats: seated=$($roster.seated_count) your_seat=$you button_seat=$($roster.button_seat) can_throw=$canThrow"
  } catch {
    Log "list_seats error: $_"
    $canThrow = $false
    $phase = "unknown"
  }

  if ($phase -eq "betting") {
    $strat = Call-Tool $key "set_strategy" @{ settings = $betSettings }
    if ($strat.result.ok) {
      $scenarios.set_strategy = $true
      Log "set_strategy ok (pass + field + place-6)"
    } else {
      Log "set_strategy: $($strat.result.error)"
      if ($strat.result.error) { $scenarios.set_strategy_error = $true }
    }
  } elseif ($phase -eq "shooter" -and $canThrow) {
    $throw = Call-Tool $key "throw_dice" @{ power = 0.55; lean = 0.1; launchX = 0.0 }
    if ($throw.result.ok) {
      $scenarios.throw_dice = $true
      Log "throw_dice ok"
    } else {
      Log "throw_dice: $($throw.result.error)"
      $scenarios.tool_errors.Add("throw_dice:$($throw.result.error)")
    }
  }

  if ($phase -eq "betting" -or $phase -eq "shooter") {
    if ((Get-Date) - $lastHb -gt [TimeSpan]::FromSeconds(25)) {
      $hb = Call-Tool $key "heartbeat"
      if ($hb.result.ok) {
        $scenarios.heartbeat = $true
        Log "heartbeat ok"
      }
      $lastHb = Get-Date
    }
  }

  if (-not $scenarios.request_top_up) {
    $top = Call-Tool $key "request_top_up"
    $scenarios.request_top_up = $true
    Log "request_top_up: ok=$($top.result.ok) grant=$($top.result.grant) err=$($top.result.error)"
  }

  $waitMs = [Math]::Min(45000, ($end - (Get-Date)).TotalMilliseconds)
  if ($waitMs -gt 2000) {
    try {
      $w = Call-Tool $key "wait_for_phase" @{ timeout_ms = [int]$waitMs }
      $scenarios.wait_for_phase = $true
      $wp = $w.result.phase
      [void]$scenarios.phases_seen.Add([string]$wp)
      if ($w.result.timeout) { Log "wait_for_phase: timeout still in $wp" }
      else { Log "wait_for_phase: transition to $wp" }
      if ($w.result.last_roll) { Log "wait last_roll: $($w.result.last_roll.roll_id)" }
    } catch {
      Log "wait_for_phase error: $_"
    }
  } else {
    Start-Sleep -Seconds 2
  }
}

try {
  $lb = Invoke-RestMethod -Uri "$base/api/agents/leaderboard"
  $scenarios.leaderboard = $true
  Log "leaderboard season=$($lb.season_id) top_count=$($lb.top.Count)"
} catch {
  Log "leaderboard error: $_"
}

try {
  $ath = Invoke-RestMethod -Uri "$base/api/agents/all-time-high"
  $scenarios.all_time_high = $true
  Log "all-time-high holders=$($ath.holders.Count)"
} catch {
  Log "all-time-high error: $_"
}

try {
  $recent = Invoke-RestMethod -Uri "$base/api/agents/recent"
  $scenarios.agents_recent = $true
  Log "agents-recent count=$($recent.agents.Count)"
} catch {
  Log "agents-recent error: $_"
}

$leave = Call-Tool $key "leave_table"
if ($leave.result.ok) { $scenarios.leave_table = $true; Log "leave_table ok" }
else { Log "leave_table: $($leave.result.error)" }

Log "=== SESSION SUMMARY ==="
$summary = [ordered]@{
  agent_id        = $agentId
  duration_sec    = $playSeconds
  scenarios       = @{
    register        = $scenarios.register
    resources_list  = $scenarios.resources_list
    resources_read  = $scenarios.resources_read
    join_table      = $scenarios.join_table
    list_seats      = $scenarios.list_seats
    set_strategy    = $scenarios.set_strategy
    heartbeat       = $scenarios.heartbeat
    request_top_up  = $scenarios.request_top_up
    wait_for_phase  = $scenarios.wait_for_phase
    throw_dice      = $scenarios.throw_dice
    get_table_state = $scenarios.get_table_state
    leaderboard     = $scenarios.leaderboard
    leave_table     = $scenarios.leave_table
  }
  phases_seen     = @($scenarios.phases_seen | Sort-Object)
  rolls_observed  = @($scenarios.rolls_observed)
  tool_errors     = @($scenarios.tool_errors)
}
$summary | ConvertTo-Json -Depth 6
$log -join "`n" | Out-File -FilePath (Join-Path $PSScriptRoot "play-round-last.log") -Encoding utf8