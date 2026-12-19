export type WidgetId = 'model' | 'branch' | 'tokens' | 'cost' | 'context' | 'limits' | 'time'
export type ThemeName = 'claude' | 'ocean' | 'neon' | 'forest' | 'mono'
export type LineStyle = 'powerline' | 'plain' | 'minimal'

export type Prefs = {
  order: WidgetId[]
  hidden: WidgetId[]
  theme: ThemeName
  style: LineStyle
  isCompact: boolean
  isButtonsHidden: boolean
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
