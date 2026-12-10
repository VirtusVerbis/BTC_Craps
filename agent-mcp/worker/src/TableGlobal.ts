import { DurableObject } from 'cloudflare:workers'
import {
  BET_CLOCK_MS,
  FEED_STALE_MS,
  RULES_VERSION,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_MISSES_ALLOWED,
  LAUNCH_PENDING_MS,
  MAX_SEATS,
  RECONNECT_GRACE_MS,
  REBUY_PURSE_CAP,
  SHOT_CLOCK_MS,
  SETTLING_MS,
  STARTER_BANK,
} from '../../../packages/agent-engine/src/agentConstants'
import { parseMcpBetSettings } from '../../../packages/agent-engine/src/parseMcpBetSettings'
import {
  defaultBetSettings,
  type ShooterBetSettings,
} from '../../../packages/agent-engine/src/shooterSlip'
import { settleMcpAgentHand } from '../../../packages/agent-engine/src/mcpHandSettlement'
import { DEFAULT_DICE_CONTROL, type DiceControlSettings } from '../../../packages/agent-engine/src/diceControl'
import {
  commitHash,
  seedFromPre,
  type RollManifest,
  type RollManifestPre,
} from '../../../packages/agent-engine/src/manifest'
import {
  buildSeatTableProfile,
  RECENT_ROLLS_MAX,
  type RecentRollSummary,
} from '../../../packages/agent-engine/src/mcpTableSnapshot'
import { simulateRoll } from '../../../packages/agent-engine/src/rollSim'
import type { Env, Seat, TablePhase } from './types'
import type { VolumeSnapshot } from '../../../packages/agent-engine/src/manifest'
import { touchAgentLastSeen } from './agentLastSeen'
import { maybeInvalidateAllTimeHighCache } from './agentPublicApi'
import {
  equityForSeat,
  flushPurseAndAth,
  invalidateLeaderboardCache,
  loadAgentPurse,
  openStakeForSeat,
  persistAgentStats,
  seasonScore,
} from './agentStats'
import { volumeForRoll } from './volumeForRoll'
import { lastRollNotice, PRESENCE_TOUCH_INTERVAL_MS } from './tablePresence'
import { lastRollSettled, type SeatLastHand } from './seatSettlement'
import { nextRollsOnPoint, nextTablePoint, shooterIndexFor, shouldPassButton } from './tableShooter'

interface TableState {
  phase: TablePhase
  phaseEndsAtMs: number
  point: number | null
  shooterSeatIndex: number
  /** Agent who holds the dice. The index is derived from this id so joins do not move the button. */
  shooterAgentId?: string | null
  seats: Seat[]
  nextJoinOrder: number
  rollSeq: number
  malfunctionSinceMs: number | null
  joinForbidden: boolean
  lastVolume: VolumeSnapshot | null
  lastRoll: RollManifest | null
  feedHealthy: boolean
  recentRolls?: RecentRollSummary[]
  rollsThisButton?: number
  rollsOnPoint?: number
}

const freshBetSettings = (): ShooterBetSettings => defaultBetSettings()
const defaultDice = (): DiceControlSettings => ({ ...DEFAULT_DICE_CONTROL })

const normalizeTableState = (s: TableState): TableState => {
  if (!s.recentRolls) s.recentRolls = []
  if (s.rollsThisButton == null) s.rollsThisButton = 0
  if (s.rollsOnPoint == null) s.rollsOnPoint = 0
  if (s.shooterAgentId === undefined) {
    const active = s.seats.filter((seat) => seat.active).sort((a, b) => a.joinOrder - b.joinOrder)
    if (active.length === 0) s.shooterAgentId = null
    else {
      const n = active.length
      const idx = ((s.shooterSeatIndex % n) + n) % n
      s.shooterAgentId = active[idx]!.agentId
    }
  }
  return s
}

export class TableGlobal extends DurableObject<Env> {
  private state: TableState | null = null

  private clockMs(env: Env): number {
    return env.FAST_CLOCK === '1' ? 3_000 : BET_CLOCK_MS
  }

  private shotMs(env: Env): number {
    return env.FAST_CLOCK === '1' ? 3_000 : SHOT_CLOCK_MS
  }

  private launchMs(env: Env): number {
    return env.FAST_CLOCK === '1' ? 1_000 : LAUNCH_PENDING_MS
  }

  private async load(): Promise<TableState> {
    if (this.state) return this.state
    const stored = await this.ctx.storage.get<TableState>('table')
    if (stored) {
      this.state = normalizeTableState(stored)
      return this.state
    }
    const fresh: TableState = normalizeTableState({
      phase: 'idle',
      phaseEndsAtMs: 0,
      point: null,
      shooterSeatIndex: 0,
      shooterAgentId: null,
      seats: [],
      nextJoinOrder: 0,
      rollSeq: 0,
      malfunctionSinceMs: null,
      joinForbidden: false,
      lastVolume: null,
      lastRoll: null,
      feedHealthy: true,
    })
    this.state = fresh
    await this.persist(fresh)
    return fresh
  }

  private async cancelAlarm(): Promise<void> {
    await this.ctx.storage.deleteAlarm()
  }

  /** No seated agents: stop clocks and house rolls until someone joins. */
  private async enterIdle(s: TableState): Promise<void> {
    s.phase = 'idle'
    s.phaseEndsAtMs = 0
    s.point = null
    s.rollsOnPoint = 0
    s.rollsThisButton = 0
    s.shooterSeatIndex = 0
    s.shooterAgentId = null
    s.lastRoll = null
    s.recentRolls = []
    await this.persist(s)
    await this.cancelAlarm()
  }

  private async ensureIdleWhenEmpty(s: TableState): Promise<void> {
    if (this.activeSeats(s).length > 0) return
    if (s.phase === 'idle') {
      await this.cancelAlarm()
      return
    }
    await this.enterIdle(s)
  }

  /** First seat after idle: open betting and schedule the hand clock. */
  private async wakeTableIfIdle(s: TableState, env: Env): Promise<void> {
    if (this.activeSeats(s).length === 0) return
    if (s.phase === 'malfunctioning') return
    if (s.phase === 'idle') {
      await this.enterBetting(s, env)
    }
  }

  private async persist(s: TableState): Promise<void> {
    this.state = s
    await this.ctx.storage.put('table', s)
  }

  private cloneState(s: TableState): TableState {
    return {
      ...s,
      recentRolls: s.recentRolls?.map((r) => ({ ...r })),
      seats: s.seats.map((seat) => ({
        ...seat,
        workingBets: seat.workingBets?.map((b) => ({ ...b })),
      })),
    }
  }

  private shooterContext(s: TableState): Record<string, unknown> {
    const active = this.activeSeats(s).sort((a, b) => a.joinOrder - b.joinOrder)
    const buttonIdx = active.length > 0 ? s.shooterSeatIndex % active.length : -1
    return {
      button_seat: buttonIdx >= 0 ? buttonIdx + 1 : null,
      button_display_name: buttonIdx >= 0 ? active[buttonIdx]!.displayName : null,
      table_point: s.point,
      rolls_this_button: s.rollsThisButton ?? 0,
      rolls_on_point: s.rollsOnPoint ?? 0,
    }
  }

  private publicFromState(s: TableState): Record<string, unknown> {
    const normalized = normalizeTableState(s)
    return {
      phase: normalized.phase,
      phase_ends_at_ms: normalized.phaseEndsAtMs,
      point: normalized.point,
      join_forbidden: normalized.joinForbidden,
      recent_rolls: normalized.recentRolls ?? [],
      shooter_context: this.shooterContext(normalized),
      seats: this.activeSeats(normalized).map((x) => {
        const base = {
          agent_id: x.agentId,
          display_name: x.displayName,
          waiting: x.waitingNextBetting,
        }
        if (x.waitingNextBetting) return base
        return {
          ...base,
          table_profile: buildSeatTableProfile(x.settings, openStakeForSeat(x)),
        }
      }),
      last_roll_id: normalized.lastRoll?.roll_id ?? null,
      last_roll: normalized.lastRoll,
      last_roll_notice: lastRollNotice(normalized.lastRoll),
      feed_healthy: normalized.feedHealthy,
    }
  }

  /** Drop poisoned in-memory table after a failed commit; next load reads durable storage. */
  private discardMemoryState(): void {
    this.state = null
  }

  private activeSeats(s: TableState): Seat[] {
    return s.seats.filter((x) => x.active)
  }

  private sortedActive(s: TableState): Seat[] {
    return this.activeSeats(s).sort((a, b) => a.joinOrder - b.joinOrder)
  }

  /** Keep shooterSeatIndex on shooterAgentId. If that player left, pass to the next join-order seat. */
  private alignShooter(s: TableState): void {
    const active = this.sortedActive(s)
    const idx = shooterIndexFor(s.seats, s.shooterAgentId ?? null)
    s.shooterSeatIndex = active.length === 0 ? 0 : idx
    if (active.length === 0) {
      s.shooterAgentId = null
      return
    }
    const holder = s.shooterAgentId
    const still = holder != null && active.some((seat) => seat.agentId === holder)
    s.shooterAgentId = still ? holder : active[idx]!.agentId
  }

  private passButton(s: TableState): void {
    const active = this.sortedActive(s)
    if (active.length === 0) {
      s.shooterSeatIndex = 0
      s.shooterAgentId = null
      return
    }
    const idx = shooterIndexFor(s.seats, s.shooterAgentId ?? null)
    const next = (idx + 1) % active.length
    s.shooterSeatIndex = next
    s.shooterAgentId = active[next]!.agentId
  }

  private seatHasButton(s: TableState, agentId: string): boolean {
    const active = this.sortedActive(s)
    if (active.length === 0) return false
    return active[s.shooterSeatIndex % active.length]?.agentId === agentId
  }

  private findActiveSeat(s: TableState, agentId: string): Seat | undefined {
    return s.seats.find((x) => x.agentId === agentId && x.active)
  }

  private lastHandForAgent(s: TableState, agentId: string): SeatLastHand | null {
    return this.findActiveSeat(s, agentId)?.lastHand ?? null
  }

  /** Persist last-seen time for seated agents (throttled unless force). */
  private async touchPresence(agentId: string, force = false): Promise<void> {
    const s = await this.load()
    const seat = this.findActiveSeat(s, agentId)
    if (!seat) return
    const now = Date.now()
    if (!force && now - seat.lastHeartbeatMs < PRESENCE_TOUCH_INTERVAL_MS) return
    seat.lastHeartbeatMs = now
    seat.missedHeartbeats = 0
    await this.persist(s)
    await touchAgentLastSeen(this.env.DB, agentId, now, force)
  }

  /** Drop seats silent longer than 2× heartbeat interval during betting/shooter. */
  private async pruneAbsentSeats(s: TableState, env: Env): Promise<boolean> {
    if (s.phase !== 'betting' && s.phase !== 'shooter') return false
    const now = Date.now()
    const limit = HEARTBEAT_INTERVAL_MS * HEARTBEAT_MISSES_ALLOWED
    let anyKicked = false
    let buttonKicked = false
    const buttonId = s.shooterAgentId ?? null
    const kicked: Seat[] = []
    for (const seat of [...this.sortedActive(s)]) {
      if (now - seat.lastHeartbeatMs <= limit) continue
      if (seat.agentId === buttonId) buttonKicked = true
      seat.active = false
      seat.missedHeartbeats = 0
      kicked.push(seat)
      anyKicked = true
    }
    for (const seat of kicked) {
      const open = openStakeForSeat(seat)
      if (open > 0) {
        seat.purse += open
        seat.workingBets = []
      }
      await flushPurseAndAth(this.env.DB, seat.agentId, seat.purse)
      await this.markReconnectGrace(seat.agentId, now)
    }
    if (kicked.length > 0) {
      await invalidateLeaderboardCache(this.env.LEADERBOARD_CACHE)
      await maybeInvalidateAllTimeHighCache(this.env.LEADERBOARD_CACHE, this.env.DB)
    }
    if (!anyKicked) return false
    this.alignShooter(s)
    await this.ensureIdleWhenEmpty(s)
    if (this.activeSeats(s).length === 0) return true
    await this.persist(s)
    if (buttonKicked && s.phase === 'shooter') {
      await this.enterLaunchPending(s, env, null)
    }
    return true
  }

  private async refreshSeats(): Promise<TableState> {
    const s = await this.load()
    await this.pruneAbsentSeats(s, this.env)
    const next = await this.load()
    await this.ensureIdleWhenEmpty(next)
    return this.load()
  }

  /** Cron/worker: evict stale agents when the table is otherwise idle. */
  async enforceHeartbeats(): Promise<void> {
    await this.refreshSeats()
  }

  private async scheduleAlarm(atMs: number): Promise<void> {
    await this.ctx.storage.setAlarm(atMs)
  }

  async alarm(): Promise<void> {
    const env = this.env
    const s = await this.refreshSeats()
    if (s.phase === 'idle' || this.activeSeats(s).length === 0) {
      await this.ensureIdleWhenEmpty(s)
      return
    }
    const now = Date.now()
    if (s.phaseEndsAtMs > now) {
      await this.scheduleAlarm(s.phaseEndsAtMs)
      return
    }
    switch (s.phase) {
      case 'betting':
        await this.enterShooter(s, env)
        break
      case 'shooter':
        await this.enterLaunchPending(s, env, null)
        break
      case 'launch_pending':
        await this.commitRoll(s, env, null)
        break
      case 'settling':
        await this.enterBetting(s, env)
        break
      default:
        break
    }
  }

  private async enterBetting(s: TableState, env: Env): Promise<void> {
    const now = Date.now()
    s.phase = 'betting'
    s.phaseEndsAtMs = now + this.clockMs(env)
    s.seats.forEach((seat) => {
      if (seat.waitingNextBetting) seat.waitingNextBetting = false
    })
    await this.persist(s)
    await this.scheduleAlarm(s.phaseEndsAtMs)
  }

  private async enterShooter(s: TableState, env: Env): Promise<void> {
    const now = Date.now()
    s.phase = 'shooter'
    s.phaseEndsAtMs = now + this.shotMs(env)
    await this.persist(s)
    await this.scheduleAlarm(s.phaseEndsAtMs)
  }

  private async enterLaunchPending(
    s: TableState,
    env: Env,
    agentThrow: { power: number; lean: number; launchX: number } | null,
  ): Promise<RollManifest | null> {
    if (agentThrow) {
      return await this.commitRoll(s, env, agentThrow)
    }
    const now = Date.now()
    s.phase = 'launch_pending'
    s.phaseEndsAtMs = now + this.launchMs(env)
    await this.persist(s)
    await this.scheduleAlarm(s.phaseEndsAtMs)
    return null
  }

  private async markReconnectGrace(agentId: string, now: number): Promise<void> {
    await persistAgentStats(this.env.DB, agentId, {
      reconnectUntilMs: now + RECONNECT_GRACE_MS,
    })
  }

  private async syncStatsAfterHand(work: TableState): Promise<void> {
    for (const seat of this.activeSeats(work)) {
      if (seat.waitingNextBetting) continue
      await persistAgentStats(this.env.DB, seat.agentId, {
        purse: seat.purse,
        equityForAth: equityForSeat(seat),
        handsPlayedDelta: 1,
        bumpAthFromPurse: true,
      })
    }
    await invalidateLeaderboardCache(this.env.LEADERBOARD_CACHE)
    await maybeInvalidateAllTimeHighCache(this.env.LEADERBOARD_CACHE, this.env.DB)
  }

  private async commitRoll(
    s: TableState,
    env: Env,
    agentThrow: { power: number; lean: number; launchX: number } | null,
  ): Promise<RollManifest> {
    if (this.activeSeats(s).length === 0) {
      await this.enterIdle(s)
      throw new Error('commitRoll with no seated agents')
    }
    const work = this.cloneState(s)
    const now = Date.now()
    work.phase = 'settling'
    work.phaseEndsAtMs = now + SETTLING_MS
    try {
      work.rollSeq += 1
      const roll_id = `r-${work.rollSeq}-${now}`
      const volume = volumeForRoll(work.lastVolume, now)
      const pointBefore = work.point
      const activeBefore = this.activeSeats(work).sort((a, b) => a.joinOrder - b.joinOrder)
      const shooterIdxBefore =
        activeBefore.length > 0 ? work.shooterSeatIndex % activeBefore.length : -1
      const shooterName =
        shooterIdxBefore >= 0 ? activeBefore[shooterIdxBefore]!.displayName : 'house'

      const pre: RollManifestPre = {
        rules_version: RULES_VERSION,
        roll_id,
        shot_at_ms: now,
        volume,
        phase: work.point == null ? 'comeOut' : 'point',
        point: work.point,
        shooter_kind: agentThrow ? 'agent' : 'house',
        agent_throw: agentThrow ?? undefined,
        dice_set_come_out: 'random',
        dice_set_point: 'random',
      }
      const commit_hash = await commitHash(pre)
      const seed_hex = await seedFromPre(pre)
      const sim = simulateRoll(seed_hex, volume, work.point, agentThrow)
      const manifest: RollManifest = {
        ...pre,
        commit_hash,
        seed_hex,
        die1: sim.die1,
        die2: sim.die2,
        total: sim.no_roll ? null : sim.total,
        hard: sim.hard,
        no_roll: sim.no_roll,
        ...(sim.throw_telemetry != null ? { throw_telemetry: sim.throw_telemetry } : {}),
      }
      work.lastRoll = manifest

      const summary: RecentRollSummary = {
        roll_id,
        shot_at_ms: now,
        shooter_display_name: shooterName,
        shooter_kind: agentThrow ? 'agent' : 'house',
        dice_phase: pointBefore == null ? 'comeOut' : 'point',
        point_before: pointBefore,
        die1: manifest.die1,
        die2: manifest.die2,
        total: manifest.total,
        hard: manifest.hard,
        no_roll: manifest.no_roll,
      }
      const history = work.recentRolls ?? []
      work.recentRolls = [summary, ...history].slice(0, RECENT_ROLLS_MAX)

      work.rollsThisButton = (work.rollsThisButton ?? 0) + 1

      if (!sim.no_roll && sim.total != null) {
        for (const seat of this.activeSeats(work)) {
          if (seat.waitingNextBetting) continue
          const hand = settleMcpAgentHand(
            seat.purse,
            seat.workingBets ?? [],
            seat.settings,
            work.point,
            sim.total,
            sim.hard,
          )
          seat.purse = hand.purse
          seat.workingBets = hand.workingBets
          const lastHand: SeatLastHand = {
            roll_id,
            point: work.point,
            total: sim.total,
            hard: sim.hard,
            ...hand.settlement,
          }
          seat.lastHand = lastHand
        }
      }

      work.point = nextTablePoint(pointBefore, sim.no_roll, sim.total)

      work.rollsOnPoint = nextRollsOnPoint(
        pointBefore,
        work.point,
        sim.no_roll,
        work.rollsOnPoint ?? 0,
      )

      await this.env.DB.prepare(
        'INSERT INTO roll_manifests (roll_id, commit_hash, manifest_json, created_at_ms) VALUES (?, ?, ?, ?)',
      )
        .bind(roll_id, commit_hash, JSON.stringify(manifest), now)
        .run()

      if (shouldPassButton(pointBefore, { no_roll: sim.no_roll, total: sim.total })) {
        this.passButton(work)
        work.rollsThisButton = 0
      }
      await this.persist(work)
      await this.scheduleAlarm(work.phaseEndsAtMs)
      await this.syncStatsAfterHand(work)
      return manifest
    } catch (e) {
      this.discardMemoryState()
      throw e
    }
  }

  async setFeedHealth(healthy: boolean, volume: VolumeSnapshot | null): Promise<void> {
    const s = await this.load()
    const now = Date.now()
    s.feedHealthy = healthy
    if (volume) s.lastVolume = volume
    if (!healthy) {
      if (s.malfunctionSinceMs == null) s.malfunctionSinceMs = now
      if (now - (s.malfunctionSinceMs ?? now) >= 15 * 60_000) s.joinForbidden = true
      // Do not stomp an in-progress hand; brief feed blips should not flash malfunctioning mid-roll.
      if (s.phase === 'betting' || s.phase === 'malfunctioning') {
        s.phase = 'malfunctioning'
      }
    } else {
      s.malfunctionSinceMs = null
      s.joinForbidden = false
      if (s.phase === 'malfunctioning') {
        if (this.activeSeats(s).length === 0) await this.enterIdle(s)
        else await this.enterBetting(s, this.env)
        return
      }
    }
    await this.persist(s)
  }

  async getPublicState(): Promise<unknown> {
    const s = await this.refreshSeats()
    return this.publicFromState(s)
  }

  async getAgentState(agentId: string): Promise<unknown> {
    const s = await this.refreshSeats()
    await this.touchPresence(agentId)
    const seat = s.seats.find((x) => x.agentId === agentId && x.active)
    const row = await this.env.DB.prepare(
      `SELECT display_name, purse, season_top_up_total, rebuy_count, hands_played, all_time_high_score
       FROM agents WHERE id = ? AND banned = 0`,
    )
      .bind(agentId)
      .first<{
        display_name: string
        purse: number
        season_top_up_total: number
        rebuy_count: number
        hands_played: number
        all_time_high_score: number
      }>()
    if (!row) return { ok: false, error: 'UNAUTHORIZED' }
    const purse = seat?.purse ?? row.purse
    const open_stake = seat ? openStakeForSeat(seat) : 0
    const equity = seat ? equityForSeat(seat) : purse
    const seasonTopUp = row.season_top_up_total
    return {
      ok: true,
      agent_id: agentId,
      display_name: row.display_name,
      seated: !!seat,
      waiting_next_betting: seat?.waitingNextBetting ?? false,
      purse,
      open_stake,
      equity,
      season_top_up_total: seasonTopUp,
      season_score: seasonScore(equity, seasonTopUp),
      rebuy_count: row.rebuy_count,
      hands_played: row.hands_played,
      all_time_high_score: row.all_time_high_score,
      feed_healthy: s.feedHealthy,
      table_phase: s.phase,
      last_hand_settlement: seat?.lastHand ?? null,
      last_roll_settled: lastRollSettled(s.lastRoll, seat?.lastHand),
    }
  }

  /** FCFS seat roster: seat numbers, names, and who has the button this hand. */
  async getSeatRoster(callerAgentId: string): Promise<unknown> {
    const s = await this.refreshSeats()
    await this.touchPresence(callerAgentId)
    const active = this.activeSeats(s).sort((a, b) => a.joinOrder - b.joinOrder)
    const buttonIdx = active.length > 0 ? s.shooterSeatIndex % active.length : -1
    const shooterPhase = s.phase === 'shooter' || s.phase === 'launch_pending'
    let youSeat: number | null = null
    const seats = active.map((seat, index) => {
      const seatNumber = index + 1
      const hasButton = index === buttonIdx
      if (seat.agentId === callerAgentId) youSeat = seatNumber
      return {
        seat: seatNumber,
        agent_id: seat.agentId,
        display_name: seat.displayName,
        waiting_next_betting: seat.waitingNextBetting,
        is_you: seat.agentId === callerAgentId,
        has_button: hasButton,
        can_throw_dice: hasButton && shooterPhase && !seat.waitingNextBetting,
      }
    })
    return {
      phase: s.phase,
      seated_count: seats.length,
      max_seats: MAX_SEATS,
      button_seat: buttonIdx >= 0 ? buttonIdx + 1 : null,
      button_display_name: buttonIdx >= 0 ? active[buttonIdx]!.displayName : null,
      your_seat: youSeat,
      seats,
    }
  }

  async isSeated(agentId: string): Promise<boolean> {
    const s = await this.load()
    return s.seats.some((x) => x.agentId === agentId && x.active)
  }

  async joinTable(agentId: string, displayName: string): Promise<{ ok: boolean; error?: string }> {
    const s = await this.refreshSeats()
    if (s.joinForbidden) return { ok: false, error: 'JOIN_FORBIDDEN' }
    if (this.activeSeats(s).length >= MAX_SEATS) return { ok: false, error: 'TABLE_FULL' }
    if (s.seats.some((x) => x.agentId === agentId && x.active)) return { ok: true }
    const waiting = s.phase !== 'betting'
    const now = Date.now()
    const returning = s.seats.find((x) => x.agentId === agentId && !x.active)
    if (returning) {
      returning.active = true
      returning.displayName = displayName
      returning.waitingNextBetting = waiting
      returning.missedHeartbeats = 0
      returning.lastHeartbeatMs = now
      this.alignShooter(s)
      await this.wakeTableIfIdle(s, this.env)
      returning.waitingNextBetting = s.phase !== 'betting'
      await this.persist(s)
      await touchAgentLastSeen(this.env.DB, agentId, now, true)
      return { ok: true }
    }
    const dbPurse = await loadAgentPurse(this.env.DB, agentId)
    s.seats.push({
      agentId,
      displayName,
      joinOrder: s.nextJoinOrder++,
      active: true,
      waitingNextBetting: waiting,
      purse: dbPurse ?? STARTER_BANK,
      workingBets: [],
      settings: freshBetSettings(),
      diceControl: defaultDice(),
      missedHeartbeats: 0,
      lastHeartbeatMs: now,
    })
    this.alignShooter(s)
    await this.wakeTableIfIdle(s, this.env)
    const seat = this.findActiveSeat(s, agentId)
    if (seat) seat.waitingNextBetting = s.phase !== 'betting'
    await this.persist(s)
    await touchAgentLastSeen(this.env.DB, agentId, now, true)
    return { ok: true }
  }

  async leaveTable(agentId: string): Promise<{ ok: boolean; error?: string }> {
    const env = this.env
    const s = await this.refreshSeats()
    const seat = s.seats.find((x) => x.agentId === agentId && x.active)
    if (!seat) return { ok: false, error: 'NOT_SEATED' }
    const wasButton = this.seatHasButton(s, agentId)
    const open = openStakeForSeat(seat)
    if (open > 0) {
      seat.purse += open
      seat.workingBets = []
    }
    seat.active = false
    seat.missedHeartbeats = 0
    this.alignShooter(s)
    const now = Date.now()
    await flushPurseAndAth(this.env.DB, agentId, seat.purse)
    await this.markReconnectGrace(agentId, now)
    await invalidateLeaderboardCache(this.env.LEADERBOARD_CACHE)
    await maybeInvalidateAllTimeHighCache(this.env.LEADERBOARD_CACHE, this.env.DB)
    if (this.activeSeats(s).length === 0) {
      await this.enterIdle(s)
      return { ok: true }
    }
    await this.persist(s)
    if (wasButton && s.phase === 'shooter') {
      await this.enterLaunchPending(s, env, null)
    }
    return { ok: true }
  }

  async heartbeat(agentId: string): Promise<{ ok: boolean }> {
    const s = await this.refreshSeats()
    if (!this.findActiveSeat(s, agentId)) return { ok: false }
    await this.touchPresence(agentId, true)
    return { ok: true }
  }

  async passShooter(agentId: string): Promise<{ ok: boolean; error?: string }> {
    const s = await this.refreshSeats()
    if (s.phase !== 'shooter') return { ok: false, error: 'INVALID_PHASE' }
    const active = this.activeSeats(s).sort((a, b) => a.joinOrder - b.joinOrder)
    if (active.length === 0) return { ok: false, error: 'INVALID_PHASE' }
    const shooter = active[s.shooterSeatIndex % active.length]
    if (shooter.agentId !== agentId) return { ok: false, error: 'NOT_SHOOTER' }
    if (shooter.waitingNextBetting) return { ok: false, error: 'WAITING_NEXT_BETTING' }
    await this.enterLaunchPending(s, this.env, null)
    return { ok: true }
  }

  async throwDice(
    agentId: string,
    t: { power: number; lean: number; launchX: number },
  ): Promise<{ ok: boolean; error?: string; last_roll?: RollManifest; roll_id?: string; purse?: number }> {
    if (![t.power, t.lean, t.launchX].every((n) => typeof n === 'number' && Number.isFinite(n))) {
      return { ok: false, error: 'INVALID_THROW' }
    }
    const s = await this.refreshSeats()
    if (s.phase !== 'shooter') return { ok: false, error: 'SHOOTER_CLOCK_CLOSED' }
    const active = this.activeSeats(s).sort((a, b) => a.joinOrder - b.joinOrder)
    const shooter = active[s.shooterSeatIndex % active.length]
    if (!shooter || shooter.agentId !== agentId) return { ok: false, error: 'NOT_SHOOTER' }
    if (shooter.waitingNextBetting) return { ok: false, error: 'WAITING_NEXT_BETTING' }
    try {
      const last_roll = await this.enterLaunchPending(s, this.env, t)
      if (!last_roll) return { ok: false, error: 'ROLL_FAILED' }
      const after = await this.load()
      const seatAfter = after.seats.find((x) => x.agentId === agentId && x.active)
      return {
        ok: true,
        last_roll,
        roll_id: last_roll.roll_id,
        throw_telemetry: last_roll.throw_telemetry ?? null,
        purse: seatAfter?.purse,
        open_stake: seatAfter ? openStakeForSeat(seatAfter) : 0,
        last_hand_settlement: seatAfter?.lastHand ?? null,
        last_roll_settled: lastRollSettled(after.lastRoll, seatAfter?.lastHand),
      }
    } catch {
      return { ok: false, error: 'ROLL_FAILED' }
    }
  }

  async requestTopUp(agentId: string): Promise<{ ok: boolean; grant?: number; error?: string }> {
    const s = await this.refreshSeats()
    const seat = s.seats.find((x) => x.agentId === agentId && x.active)
    if (!seat) return { ok: false, error: 'NOT_SEATED' }
    if (seat.purse >= REBUY_PURSE_CAP) return { ok: false, error: 'TOP_UP_NOT_NEEDED' }
    const grant = REBUY_PURSE_CAP - seat.purse
    seat.purse += grant
    await this.env.DB.prepare(
      'UPDATE agents SET purse = purse + ?, season_top_up_total = season_top_up_total + ?, rebuy_count = rebuy_count + 1 WHERE id = ?',
    )
      .bind(grant, grant, agentId)
      .run()
    await this.persist(s)
    await invalidateLeaderboardCache(this.env.LEADERBOARD_CACHE)
    return { ok: true, grant }
  }

  async setStrategy(
    agentId: string,
    raw: unknown,
  ): Promise<{ ok: boolean; error?: string; message?: string }> {
    const parsed = parseMcpBetSettings(raw)
    if (!parsed.ok) return { ok: false, error: 'INVALID_STRATEGY', message: parsed.message }
    const s = await this.refreshSeats()
    if (s.phase !== 'betting') return { ok: false, error: 'BET_CLOCK_CLOSED' }
    const seat = this.findActiveSeat(s, agentId)
    if (!seat) return { ok: false, error: 'NOT_SEATED' }
    seat.settings = parsed.settings
    seat.lastHeartbeatMs = Date.now()
    seat.missedHeartbeats = 0
    await this.persist(s)
    await persistAgentStats(this.env.DB, agentId, {
      strategyJson: JSON.stringify(parsed.settings),
    })
    await invalidateLeaderboardCache(this.env.LEADERBOARD_CACHE)
    return { ok: true }
  }

  async waitForPhase(agentId: string, timeoutMs: number): Promise<unknown> {
    const s = await this.refreshSeats()
    await this.touchPresence(agentId, true)
    const startPhase = s.phase
    const startRollId = s.lastRoll?.roll_id ?? null
    const deadline = Date.now() + Math.min(timeoutMs, 90_000)
    let lastPrune = Date.now()
    let lastPresence = Date.now()
    while (Date.now() < deadline) {
      const now = Date.now()
      if (now - lastPresence >= PRESENCE_TOUCH_INTERVAL_MS) {
        await this.touchPresence(agentId, true)
        lastPresence = now
      }
      const cur =
        now - lastPrune >= HEARTBEAT_INTERVAL_MS ? await this.refreshSeats() : await this.load()
      if (now - lastPrune >= HEARTBEAT_INTERVAL_MS) lastPrune = now
      const rollId = cur.lastRoll?.roll_id ?? null
      if (cur.phase !== startPhase || rollId !== startRollId) {
        const snap = await this.load()
        const table = this.publicFromState(snap)
        return {
          phase: snap.phase,
          phase_ends_at_ms: snap.phaseEndsAtMs,
          point: snap.point,
          last_roll: snap.lastRoll,
          last_roll_notice: lastRollNotice(snap.lastRoll),
          last_hand_settlement: this.lastHandForAgent(snap, agentId),
          last_roll_settled: lastRollSettled(snap.lastRoll, this.lastHandForAgent(snap, agentId)),
          table,
        }
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    const snap = await this.load()
    return {
      phase: snap.phase,
      timeout: true,
      timeout_ms_used: Math.min(timeoutMs, 90_000),
      last_hand_settlement: this.lastHandForAgent(snap, agentId),
      last_roll_settled: lastRollSettled(snap.lastRoll, this.lastHandForAgent(snap, agentId)),
    }
  }
}