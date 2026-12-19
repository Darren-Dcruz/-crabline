export type WidgetId = 'model' | 'branch' | 'tokens' | 'cost' | 'context' | 'limits' | 'time' | 'lines'
export type ThemeName = 'claude' | 'ocean' | 'neon' | 'forest' | 'mono' | 'custom'
export type LineStyle = 'powerline' | 'plain' | 'minimal'

export type Prefs = {
  order: WidgetId[]
  hidden: WidgetId[]
  theme: ThemeName
  style: LineStyle
  isCompact: boolean
  isButtonsHidden: boolean
  /** Colors for the `custom` theme, as #rrggbb. */
  custom: string[]
  /** Daily spending budget in USD; 0 is off. */
  budget: number
}

export type ActiveTool = { id: string; tool: string; label: string }
export type RunningAgent = { id: string; type: string; description: string }
export type TaskItem = {
  id: string
  subject: string
  activeForm: string
  status: 'pending' | 'in_progress' | 'completed'
}

export type RateLimit = { kind: string; pct: number; resetsAt?: string }

export type Hud = {
  model: string
  branch: string
  dirty: number
  tokens: number
  window: number
  percent: number
  usd: number
  tools: ActiveTool[]
  agents: RunningAgent[]
  tasks: TaskItem[]
  limits: RateLimit[]
  startedAt: number
  /** Context percent at the end of each recent main turn, for the forecast. */
  ctxHistory: number[]
  /** When the running main turn began; 0 between turns. */
  turnStartedAt: number
  /** Uncommitted lines added and removed, from git diff --shortstat. */
  added: number
  removed: number
  /** Spent today across all sessions, in USD. */
  today: number
}

export type Crab = {
  frame: number
  saying: string
  sayUntil: number
  pets: number
  isEditing: boolean
  selected: number
  petUntil: number
  lastActive: number
  minute: number
  shells: number
  /** Tasks completed toward the next shell. */
  shellTicks: number
}

declare module 'claude-code' {
  interface PluginState {
    'crabline': {
      hud: Shaped<Hud>
      prefs: Shaped<Prefs>
      crab: Shaped<Crab>
    }
  }
}
