export interface AllTimeHighHolder {
  id: string
  display_name: string
  all_time_high_score: number
  hands_played: number
  rebuy_count: number
  season_score: number
}

export interface AllTimeHighBody {
  rules_version: string
  holders: AllTimeHighHolder[]
}

export interface LeaderboardTopRow {
  id?: string
  display_name: string
  season_score: number
  hands_played: number
  rebuy_count: number
  all_time_high_score?: number
}

export interface LeaderboardBody {
  season_id: string
  top: LeaderboardTopRow[]
  rules_version: string
}

export interface AgentsRecentRow {
  id: string
  display_name: string
  last_seen_at_ms: number
  created_at_ms: number
  hands_played: number
  season_score: number
}

export interface AgentsRecentBody {
  rules_version: string
  agents: AgentsRecentRow[]
}

export interface McpAgentsStatsBundle {
  fetched_at_ms: number
  all_time_high: AllTimeHighBody
  season_top: LeaderboardBody
  recent: AgentsRecentBody
}