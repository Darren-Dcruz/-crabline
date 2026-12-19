import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {
  Crab,
  Hud,
  LineStyle,
  Prefs,
  RateLimit,
  TaskItem,
  ThemeName,
  WidgetId,
} from '../types'

// ── state ────────────────────────────────────────────────────────────────

const ALL_WIDGETS: WidgetId[] = ['model', 'branch', 'lines', 'context', 'limits', 'tokens', 'cost', 'time']
// When the band is too narrow, widgets are dropped in this order; model goes last.
const DROP_ORDER: WidgetId[] = ['time', 'lines', 'cost', 'tokens', 'branch', 'limits', 'context', 'model']
// With a daily budget set, the cost widget matters more and stays longer.
const BUDGET_DROP_ORDER: WidgetId[] = ['time', 'lines', 'tokens', 'branch', 'cost', 'limits', 'context', 'model']
// Below this many columns the crab switches to its one-line form by itself.
const NARROW_COLUMNS = 80
// The crab dozes off after this long with nothing happening.
const SLEEP_MS = 5 * 60_000
// A main turn longer than this gets a toast when it finishes.
const LONG_TURN_MS = 2 * 60_000
// Completed tasks per shell found.
const TASKS_PER_SHELL = 10
const HEX = /^#[0-9a-f]{6}$/i
type BuiltInTheme = Exclude<ThemeName, 'custom'>
const THEMES: BuiltInTheme[] = ['claude', 'ocean', 'neon', 'forest', 'mono']
const STYLES: LineStyle[] = ['powerline', 'plain', 'minimal']

const DEFAULT_PREFS: Prefs = {
  order: [...ALL_WIDGETS],
  hidden: [],
  theme: 'claude',
  style: 'powerline',
  isCompact: false,
  isButtonsHidden: false,
  custom: [],
  budget: 0,
}

const EMPTY_HUD: Hud = {
  model: '',
  branch: '',
  dirty: 0,
  tokens: 0,
  window: 0,
  percent: 0,
  usd: 0,
  tools: [],
  agents: [],
  tasks: [],
  limits: [],
  startedAt: 0,
  ctxHistory: [],
  turnStartedAt: 0,
  added: 0,
  removed: 0,
  today: 0,
}

const EMPTY_CRAB: Crab = {
  frame: 0,
  saying: '',
  sayUntil: 0,
  pets: 0,
  isEditing: false,
  selected: 0,
  petUntil: 0,
  lastActive: 0,
  minute: 0,
  shells: 0,
  shellTicks: 0,
}

const hud = atom({ plugin: 'crabline', key: 'hud' } as const, EMPTY_HUD, {
  shape: 'hud-4',
})
const prefs = atom({ plugin: 'crabline', key: 'prefs' } as const, DEFAULT_PREFS, {
  shape: 'prefs-4',
})
const crab = atom({ plugin: 'crabline', key: 'crab' } as const, EMPTY_CRAB, {
  shape: 'crab-3',
})

// ── themes ───────────────────────────────────────────────────────────────

type Palette = {
  fg: string
  seg: Record<WidgetId, string>
  shell: string
  accent: string
}

const PALETTES: Record<BuiltInTheme, Palette> = {
  claude: {
    fg: '#1a1a1a',
    seg: { model: '#D97757', branch: '#E8A87C', context: '#C15F3C', tokens: '#F0C9A8', cost: '#B5543A', limits: '#E07B5F', time: '#F5DCC4', lines: '#CC785C' },
    shell: '#D97757',
    accent: '#F0C9A8',
  },
  ocean: {
    fg: '#0b1d2a',
    seg: { model: '#4FC3F7', branch: '#81D4FA', context: '#29B6F6', tokens: '#B3E5FC', cost: '#0288D1', limits: '#4DD0E1', time: '#E1F5FE', lines: '#26C6DA' },
    shell: '#4FC3F7',
    accent: '#B3E5FC',
  },
  neon: {
    fg: '#120018',
    seg: { model: '#FF4FD8', branch: '#B388FF', context: '#00E5FF', tokens: '#76FF03', cost: '#FFEA00', limits: '#FF9100', time: '#FFFFFF', lines: '#64FFDA' },
    shell: '#FF4FD8',
    accent: '#00E5FF',
  },
  forest: {
    fg: '#0f1a0f',
    seg: { model: '#81C784', branch: '#A5D6A7', context: '#66BB6A', tokens: '#C5E1A5', cost: '#388E3C', limits: '#AED581', time: '#DCEDC8', lines: '#9CCC65' },
    shell: '#81C784',
    accent: '#C5E1A5',
  },
  mono: {
    fg: '#111111',
    seg: { model: '#E0E0E0', branch: '#BDBDBD', context: '#9E9E9E', tokens: '#D6D6D6', cost: '#8A8A8A', limits: '#C4C4C4', time: '#F5F5F5', lines: '#AFAFAF' },
    shell: '#E0E0E0',
    accent: '#BDBDBD',
  },
}

const luminance = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

// The custom theme spreads the person's colors over the widgets in turn.
const paletteOf = (p: Prefs): Palette => {
  if (p.theme !== 'custom') return PALETTES[p.theme]
  if (p.custom.length === 0) return PALETTES.claude
  const c = (i: number) => p.custom[i % p.custom.length] ?? '#D97757'
  const avg = p.custom.reduce((n, x) => n + luminance(x), 0) / p.custom.length
  return {
    fg: avg >= 0.5 ? '#1a1a1a' : '#f5f5f5',
    seg: Object.fromEntries(ALL_WIDGETS.map((w, i) => [w, c(i)])) as Record<WidgetId, string>,
    shell: c(0),
    accent: c(1),
  }
}

const themeCycle = (p: Prefs): ThemeName[] => (p.custom.length > 0 ? [...THEMES, 'custom'] : THEMES)

// ── helpers ──────────────────────────────────────────────────────────────

const PET_LINES = [
  '*click click* ♥',
  'pinch of approval!',
  'sideways shuffle of joy',
  'bubbles... ♥',
  'I guard your context window',
  'claws ready, boss',
]

const randomLine = (): string =>
  PET_LINES[Math.floor(Math.random() * PET_LINES.length)] ?? '♥'

const prettyModel = (id: string): string => {
  const m = /claude-([a-z]+)-(\d+)-(\d+)/i.exec(id)
  if (!m) return id || '…'
  const [, fam = '', a = '', b = ''] = m
  const name = fam.charAt(0).toUpperCase() + fam.slice(1)
  return `${name} ${a}.${b}${/\[1m\]/.test(id) ? ' 1M' : ''}`
}

const kfmt = (n: number): string =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`

const bar = (pct: number, width: number): string => {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)))
  return '█'.repeat(filled) + '░'.repeat(width - filled)
}

const ctxColor = (pct: number): string =>
  pct >= 90 ? '#FF5252' : pct >= 70 ? '#FFC107' : '#69F0AE'

const baseName = (p: unknown): string =>
  typeof p === 'string' ? p.split(/[\\/]/).pop() ?? p : ''

const toolLabel = (tool: string, input: Record<string, unknown>): string => {
  if (tool === 'Bash' || tool === 'PowerShell') {
    const d = input.description ?? input.command
    return typeof d === 'string' ? d.slice(0, 28) : ''
  }
  if (input.file_path) return baseName(input.file_path)
  if (typeof input.pattern === 'string') return input.pattern.slice(0, 20)
  if (typeof input.url === 'string') return input.url.replace(/^https?:\/\//, '').slice(0, 24)
  return ''
}

const resultText = (ran: unknown): string => {
  const t = (ran as { text?: unknown } | null)?.text
  return typeof t === 'string' ? t : ''
}

const LIMIT_LABELS: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: '$' }

const toLimits = (list: readonly { kind: string; percentUsed: number; resetsAt?: string }[]): RateLimit[] =>
  list.map(l => ({ kind: l.kind, pct: l.percentUsed, resetsAt: l.resetsAt }))

// 42m, 1h05m, 2d3h
const dur = (ms: number): string => {
  const m = Math.max(0, Math.floor(ms / 60_000))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h${String(m % 60).padStart(2, '0')}m` : `${Math.floor(h / 24)}d${h % 24}h`
}

const limitText = (limits: readonly RateLimit[], now: number): string =>
  limits
    .map(l => {
      const at = Date.parse(l.resetsAt ?? '')
      const left = Number.isFinite(at) && at > now ? ` (${dur(at - now)})` : ''
      return `${LIMIT_LABELS[l.kind] ?? l.kind} ${Math.round(l.pct)}%${left}`
    })
    .join(' · ')

// 42s, 3m05s, then as dur
const durS = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  return s < 3600 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : dur(ms)
}

// Turns until the context is full, from how fast it grew over recent turns.
const turnsLeft = (h: readonly number[]): number | undefined => {
  const first = h[0]
  const last = h.at(-1)
  if (h.length < 3 || first === undefined || last === undefined) return undefined
  const rate = (last - first) / (h.length - 1)
  return rate >= 0.5 ? Math.max(0, Math.ceil((100 - last) / rate)) : undefined
}

const doneCount = (tasks: readonly TaskItem[]): number => tasks.filter(t => t.status === 'completed').length

const allDone = (tasks: readonly TaskItem[]): boolean =>
  tasks.length > 0 && tasks.every(t => t.status === 'completed')

// Fit the widgets to the room: drop them in order until the line fits.
const fitWidgets = (
  shown: readonly WidgetId[],
  text: Record<WidgetId, string>,
  room: number,
  dropOrder: readonly WidgetId[],
): WidgetId[] => {
  const width = (ws: readonly WidgetId[]) => ws.reduce((n, w) => n + text[w].length + 3, 0)
  let ws = [...shown]
  for (const drop of dropOrder) {
    if (width(ws) <= room || ws.length <= 1) break
    ws = ws.filter(w => w !== drop)
  }
  return ws
}

// ── data refresh ─────────────────────────────────────────────────────────

const refreshUsage = async ($: EngineInterface) => {
  const u = await $.session.usage()
  const tokens = u.context.tokens ?? 0
  const window = u.context.window
  const percent = u.context.percent ?? (window ? (tokens / window) * 100 : 0)
  const usd = u.cost?.usd ?? 0
  const limits = toLimits(u.rateLimits)
  await update($, hud, hd => ({ ...hd, tokens, window, percent, usd, limits, startedAt: u.startedAt }))
  await trackSpend($)
}

type Spend = { day: string; sessions: Record<string, number> }

// Today's spend across sessions: each session's cost, keyed by when it began,
// so a reload or a second report never counts it twice.
// shortcut: the day is UTC and a session counts in full to the day it is seen
// in; fine for a soft budget, keep per-day deltas if it must be exact.
const trackSpend = async ($: EngineInterface) => {
  const now = await $.clock.now()
  const hd = await read($, hud)
  const day = new Date(now).toISOString().slice(0, 10)
  const saved = (await $.store.get('spend')) as Partial<Spend> | undefined
  const sessions: Record<string, number> = {}
  if (saved?.day === day && saved.sessions && typeof saved.sessions === 'object') {
    for (const [k, v] of Object.entries(saved.sessions)) if (typeof v === 'number' && Number.isFinite(v)) sessions[k] = v
  }
  const key = String(hd.startedAt)
  if (sessions[key] !== hd.usd) {
    sessions[key] = hd.usd
    await $.store.set('spend', { day, sessions })
  }
  const today = Object.values(sessions).reduce((n, v) => n + v, 0)
  await update($, hud, x => ({ ...x, today }))
  const { budget } = await read($, prefs)
  if (budget <= 0) return
  if (hd.today < budget && today >= budget) {
    await say($, 'over budget today! 💸', 8000)
    $.ui.toast(`🦀 You've spent $${today.toFixed(2)} today, over your $${budget} budget.`)
  } else if (hd.today < budget * 0.8 && today >= budget * 0.8) {
    await say($, `80% of today's budget spent`, 8000)
    $.ui.toast(`🦀 $${today.toFixed(2)} of your $${budget} daily budget spent.`)
  }
}

const collectShells = async ($: EngineInterface, gained: number) => {
  const before = (await read($, crab)).shells
  const c = await update($, crab, x => {
    const ticks = x.shellTicks + gained
    return { ...x, shells: x.shells + Math.floor(ticks / TASKS_PER_SHELL), shellTicks: ticks % TASKS_PER_SHELL }
  })
  await $.store.set('shells', { shells: c.shells, shellTicks: c.shellTicks })
  if (c.shells > before) await cheer($, `found a shell! 🐚×${c.shells}`, 6000)
}

const refreshModel = async ($: EngineInterface) => {
  const model = prettyModel(await $.session.model())
  await update($, hud, hd => ({ ...hd, model }))
}

const refreshGit = async ($: EngineInterface) => {
  try {
    const b = await $.process.run(['git', 'branch', '--show-current'], { timeoutMs: 3000 })
    if (b.exitCode !== 0) {
      await update($, hud, hd => ({ ...hd, branch: '', dirty: 0, added: 0, removed: 0 }))
      return
    }
    const s = await $.process.run(['git', 'status', '--porcelain'], { timeoutMs: 3000 })
    const dirty = s.exitCode === 0 ? s.stdout.split('\n').filter(l => l.trim()).length : 0
    const d = await $.process.run(['git', 'diff', '--shortstat', 'HEAD'], { timeoutMs: 3000 })
    const stat = d.exitCode === 0 ? d.stdout : ''
    const added = Number(/(\d+) insertion/.exec(stat)?.[1] ?? 0)
    const removed = Number(/(\d+) deletion/.exec(stat)?.[1] ?? 0)
    const branch = b.stdout.trim() || 'detached'
    await update($, hud, hd => ({ ...hd, branch, dirty, added, removed }))
  } catch {
    await update($, hud, hd => ({ ...hd, branch: '', dirty: 0, added: 0, removed: 0 }))
  }
}

const savePrefs = async ($: EngineInterface, next: (p: Prefs) => Prefs) => {
  const p = await update($, prefs, next)
  await $.store.set('prefs', await read($, prefs))
  return p
}

const say = async ($: EngineInterface, text: string, ms = 4000) => {
  const now = await $.clock.now()
  await update($, crab, c => ({ ...c, saying: text, sayUntil: now + ms }))
}

// Arms up with a ♥ for a while: after a pet, or when every task is done.
const cheer = async ($: EngineInterface, text: string, ms = 4000) => {
  const now = await $.clock.now()
  await update($, crab, c => ({ ...c, saying: text, sayUntil: now + ms, petUntil: now + ms, lastActive: now }))
}

const wake = async ($: EngineInterface) => {
  const now = await $.clock.now()
  await update($, crab, c => ({ ...c, lastActive: now }))
}

const cycle = <T,>(list: readonly T[], cur: T): T => list[(list.indexOf(cur) + 1) % list.length] ?? cur

// ── the crab ─────────────────────────────────────────────────────────────

// Claw'd, drawn in block pixels: arms out when idle, arms up and legs
// shuffling while Claude works, a mark beside him for his mood.
const crabMark = (hd: Hud, isWorking: boolean, isPetted: boolean, isAsleep = false): string => {
  if (isPetted) return '♥'
  if (hd.percent >= 90) return '!!'
  if (hd.percent >= 70) return '?'
  if (hd.agents.length > 0) return `+${hd.agents.length}`
  if (isWorking) return '…'
  if (isAsleep) return 'zZ'
  return ''
}

const crabArt = (c: Crab, hd: Hud, isWorking: boolean, isPetted: boolean, isAsleep: boolean): string[] => {
  const alt = c.frame % 2 === 1
  const mark = crabMark(hd, isWorking, isPetted, isAsleep).padEnd(2)
  const armsUp = isPetted || (isWorking && alt)
  const top = armsUp ? '▗▟▛███▜▙▖' : ' ▐▛███▜▌ '
  const mid = armsUp ? ' ▐█████▌ ' : '▝▜█████▛▘'
  const legs = isWorking && alt ? '  ▝▝ ▘▘  ' : '  ▘▘ ▝▝  '
  return [`${top} ${mark}`, `${mid}   `, `${legs}   `]
}

const crabColor = (hd: Hud, shell: string): string => (hd.percent >= 90 ? '#FF5252' : shell)

// ── interactions ───────────────────────────────────────────────────────

const petCrab = async ($: EngineInterface) => {
  const hd = await read($, hud)
  await update($, crab, c => ({ ...c, pets: c.pets + 1, frame: c.frame + 1 }))
  const pets = (await read($, crab)).pets
  if (hd.percent >= 90) {
    await wake($)
    return say($, 'too full to play! /compact please', 6000)
  }
  if (pets % 10 === 0) return cheer($, `${pets} pets! you are my favourite human ♥`)
  return cheer($, randomLine())
}

const moveSelected = async ($: EngineInterface, dir: -1 | 1) => {
  const c = await read($, crab)
  const p = await read($, prefs)
  const to = c.selected + dir
  if (to < 0 || to >= p.order.length) return
  const order = [...p.order]
  const a = order[c.selected]
  const b = order[to]
  if (!a || !b) return
  order[c.selected] = b
  order[to] = a
  await savePrefs($, x => ({ ...x, order }))
  await update($, crab, x => ({ ...x, selected: to }))
}

const toggleSelected = async ($: EngineInterface) => {
  const c = await read($, crab)
  const p = await read($, prefs)
  const w = p.order[c.selected]
  if (!w) return
  const hidden = p.hidden.includes(w) ? p.hidden.filter(x => x !== w) : [...p.hidden, w]
  await savePrefs($, x => ({ ...x, hidden }))
}

// ── module ───────────────────────────────────────────────────────────────

export const register: Register = on => {
  let isWorking = false
  let ticker: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const saved = (await $.store.get('prefs')) as Partial<Prefs> | undefined
    if (saved && Array.isArray(saved.order)) {
      const order = saved.order.filter((w): w is WidgetId => ALL_WIDGETS.includes(w as WidgetId))
      for (const w of ALL_WIDGETS) if (!order.includes(w)) order.push(w)
      const custom = Array.isArray(saved.custom) ? saved.custom.filter((x): x is string => typeof x === 'string' && HEX.test(x)) : []
      await update($, prefs, () => ({
        ...DEFAULT_PREFS,
        ...saved,
        order,
        // A stored name this version doesn't know would leave the band without colors.
        theme:
          THEMES.includes(saved.theme as BuiltInTheme) || (saved.theme === 'custom' && custom.length > 0)
            ? (saved.theme as ThemeName)
            : DEFAULT_PREFS.theme,
        style: STYLES.includes(saved.style as LineStyle) ? (saved.style as LineStyle) : DEFAULT_PREFS.style,
        custom,
        budget: typeof saved.budget === 'number' && Number.isFinite(saved.budget) && saved.budget > 0 ? saved.budget : 0,
      }))
    }
    const shells = (await $.store.get('shells')) as { shells?: unknown; shellTicks?: unknown } | undefined
    const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
    await update($, crab, c => ({ ...c, shells: count(shells?.shells), shellTicks: count(shells?.shellTicks) % TASKS_PER_SHELL }))

    await $.command.register({
      name: 'crab',
      description:
        'Claude crab HUD: /crab theme <claude|ocean|neon|forest|mono|custom #hex,…> · style <powerline|plain|minimal> · widgets <a,b,c> · budget <usd|off> · compact · buttons · pet · reset',
    })

    await wake($)
    ticker?.cancel()
    try {
    ticker = $.clock.every(500, () => {
      void (async () => {
        const c = await read($, crab)
        const now = await $.clock.now()
        if (isWorking) {
          await update($, crab, x => ({ ...x, frame: x.frame + 1 }))
        } else if (c.saying && now > c.sayUntil) {
          await update($, crab, x => ({ ...x, saying: '' }))
        }
        // Once a minute, so the timers and the sleepy crab redraw while idle.
        const minute = Math.floor(now / 60_000)
        if (minute !== c.minute) await update($, crab, x => ({ ...x, minute }))
      })()
    })
    } catch {
      ticker = undefined
    }

    await Promise.all([refreshUsage($), refreshModel($), refreshGit($)])
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const tokens = e.context.tokens ?? 0
    const window = e.context.window
    const percent = e.context.percent ?? (window ? (tokens / window) * 100 : 0)
    const prev = await read($, hud)
    const before = prev.percent
    const limits = toLimits(e.rateLimits)
    await update($, hud, hd => ({ ...hd, tokens, window, percent, usd: e.cost?.usd ?? hd.usd, limits }))
    await trackSpend($)
    for (const l of limits) {
      const was = prev.limits.find(x => x.kind === l.kind)?.pct ?? 0
      if (was < 90 && l.pct >= 90) {
        const label = LIMIT_LABELS[l.kind] ?? l.kind
        await say($, `${label} limit at ${Math.round(l.pct)}%! pace yourself`, 8000)
        $.ui.toast(`🦀 Your ${label} usage limit is ${Math.round(l.pct)}% used.`)
      }
    }
    if (before < 90 && percent >= 90) {
      await say($, 'context almost full! try /compact', 8000)
      $.ui.toast('🦀 Context is over 90% full. Consider /compact.')
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) {
      isWorking = true
      await wake($)
      const now = await $.clock.now()
      await update($, hud, hd => ({ ...hd, turnStartedAt: now }))
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId) return r
    isWorking = false
    await wake($)
    await update($, hud, hd => ({ ...hd, tools: [] }))
    await Promise.all([refreshUsage($), refreshModel($), refreshGit($)])
    const now = await $.clock.now()
    const hd = await read($, hud)
    if (hd.turnStartedAt > 0 && now - hd.turnStartedAt >= LONG_TURN_MS) {
      $.ui.toast(`🦀 Done after ${durS(now - hd.turnStartedAt)}.`)
    }
    // A drop (a /compact) starts the forecast over.
    const last = hd.ctxHistory.at(-1)
    const ctxHistory = last !== undefined && hd.percent < last - 1 ? [hd.percent] : [...hd.ctxHistory, hd.percent].slice(-6)
    await update($, hud, x => ({ ...x, turnStartedAt: 0, ctxHistory }))
    return r
  })

  on('tool.call', async ($, e, next) => {
    const input = e as unknown as Record<string, unknown>
    const tool = String(e.tool)
    const id = e.tool_use_id
    await update($, hud, hd => ({
      ...hd,
      tools: [...hd.tools, { id, tool, label: toolLabel(tool, input) }].slice(-6),
    }))

    try {
      const ran = await next(e)
      const tasksBefore = (await read($, hud)).tasks
      const wasDone = allDone(tasksBefore)

      if (tool === 'TodoWrite' && Array.isArray(input.todos)) {
        const todos = input.todos as { content: string; status: TaskItem['status']; activeForm: string }[]
        await update($, hud, hd => ({
          ...hd,
          tasks: todos.map((t, i) => ({
            id: String(i),
            subject: t.content,
            activeForm: t.activeForm,
            status: t.status,
          })),
        }))
      } else if (tool === 'TaskCreate' && typeof input.subject === 'string') {
        const m = /#?(\d+)/.exec(resultText(ran))
        const task: TaskItem = {
          id: m?.[1] ?? String(Date.now()),
          subject: input.subject,
          activeForm: typeof input.activeForm === 'string' ? input.activeForm : input.subject,
          status: 'pending',
        }
        await update($, hud, hd => ({ ...hd, tasks: [...hd.tasks, task] }))
      } else if (tool === 'TaskUpdate' && typeof input.taskId === 'string') {
        const tid = input.taskId
        const status = input.status as TaskItem['status'] | 'deleted' | undefined
        await update($, hud, hd => ({
          ...hd,
          tasks:
            status === 'deleted'
              ? hd.tasks.filter(t => t.id !== tid)
              : hd.tasks.map(t =>
                  t.id === tid
                    ? {
                        ...t,
                        status: status ?? t.status,
                        subject: typeof input.subject === 'string' ? input.subject : t.subject,
                        activeForm: typeof input.activeForm === 'string' ? input.activeForm : t.activeForm,
                      }
                    : t,
                ),
        }))
      }

      const tasksAfter = (await read($, hud)).tasks
      if (!wasDone && allDone(tasksAfter)) await cheer($, 'all tasks done! ♥', 6000)
      const gained = doneCount(tasksAfter) - doneCount(tasksBefore)
      if (gained > 0) await collectShells($, gained)

      return ran
    } finally {
      await update($, hud, hd => ({ ...hd, tools: hd.tools.filter(t => t.id !== id) }))
    }
  })

  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    if (r.agentId) {
      const agent = { id: r.agentId, type: e.subagentType, description: e.description }
      await update($, hud, hd => ({ ...hd, agents: [...hd.agents, agent] }))
    }
    return r
  })

  on('agent.report', async ($, e, next) => {
    await update($, hud, hd => ({ ...hd, agents: hd.agents.filter(a => a.id !== e.agentId) }))
    return next(e)
  })

  // ── /crab command ──────────────────────────────────────────────────────

  on('command.run', { command: 'crab' }, async ($, e) => {
    const [sub = '', ...rest] = e.args.trim().split(/\s+/)
    const arg = rest.join(' ').trim()

    if (sub === 'theme') {
      if (rest[0] === 'custom') {
        const colors = rest.slice(1).join(',').split(/[,\s]+/).filter(x => HEX.test(x))
        const p = await read($, prefs)
        if (colors.length === 0 && p.custom.length === 0) {
          return { text: 'Give colors as hex: /crab theme custom #ff7f50,#ffd166,#06d6a0' }
        }
        await savePrefs($, x => ({ ...x, theme: 'custom', custom: colors.length > 0 ? colors : x.custom }))
        return { text: `🦀 Theme: custom (${(colors.length > 0 ? colors : p.custom).join(', ')})` }
      }
      if (!THEMES.includes(arg as BuiltInTheme)) return { text: `Themes: ${THEMES.join(', ')}, custom #hex,#hex,…` }
      await savePrefs($, p => ({ ...p, theme: arg as ThemeName }))
      return { text: `🦀 Theme: ${arg}` }
    }
    if (sub === 'budget') {
      const usd = Number(arg.replace(/^\$/, ''))
      if (arg === 'off' || arg === '0') {
        await savePrefs($, p => ({ ...p, budget: 0 }))
        return { text: '🦀 Daily budget off' }
      }
      if (!Number.isFinite(usd) || usd <= 0) return { text: 'Usage: /crab budget 5 (USD a day) or /crab budget off' }
      await savePrefs($, p => ({ ...p, budget: usd }))
      await trackSpend($)
      return { text: `🦀 Daily budget: $${usd}` }
    }
    if (sub === 'style') {
      if (!STYLES.includes(arg as LineStyle)) return { text: `Styles: ${STYLES.join(', ')}` }
      await savePrefs($, p => ({ ...p, style: arg as LineStyle }))
      return { text: `🦀 Style: ${arg}` }
    }
    if (sub === 'widgets') {
      const want = arg.split(/[,\s]+/).filter((w): w is WidgetId => ALL_WIDGETS.includes(w as WidgetId))
      if (want.length === 0) return { text: `Widgets: ${ALL_WIDGETS.join(', ')} (comma-separated, in order)` }
      await savePrefs($, p => ({
        ...p,
        order: [...want, ...ALL_WIDGETS.filter(w => !want.includes(w))],
        hidden: ALL_WIDGETS.filter(w => !want.includes(w)),
      }))
      return { text: `🦀 Widgets: ${want.join(' → ')}` }
    }
    if (sub === 'compact') {
      const p = await savePrefs($, x => ({ ...x, isCompact: !x.isCompact }))
      return { text: `🦀 ${p.isCompact ? 'Compact' : 'Full'} mode` }
    }
    if (sub === 'buttons') {
      const p = await savePrefs($, x => ({ ...x, isButtonsHidden: !x.isButtonsHidden }))
      return { text: `🦀 Buttons ${p.isButtonsHidden ? 'shrunk to icons' : 'shown'}` }
    }
    if (sub === 'pet') {
      await petCrab($)
      return { text: '🦀 ♥' }
    }
    if (sub === 'reset') {
      await savePrefs($, () => DEFAULT_PREFS)
      return { text: '🦀 Reset to defaults.' }
    }
    return {
      text:
        'Usage: /crab theme <name> | style <powerline|plain|minimal> | widgets model,branch,lines,context,limits,tokens,cost,time | budget <usd|off> | compact | buttons | pet | reset\n' +
        'In the band (click it or ctrl+x tab): p pet · t theme · s style · w arrange widgets · c compact',
    }
  })

  // ── drawing ────────────────────────────────────────────────────────────

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const [hd, p, c] = await Promise.all([read($, hud), read($, prefs), read($, crab)])
    const pal = paletteOf(p)
    const isOverBudget = p.budget > 0 && hd.today >= p.budget
    const segColor = (w: WidgetId) => (w === 'cost' && isOverBudget ? '#FF5252' : pal.seg[w])
    const now = await $.clock.now()
    const working = e.props.isWorking || isWorking
    const saying = c.saying && now <= c.sayUntil ? c.saying : ''
    const isPetted = now <= c.petUntil
    const isAsleep = !working && !isPetted && now - c.lastActive > SLEEP_MS

    // widget segments
    const segText: Record<WidgetId, string> = {
      model: `◆ ${hd.model || '…'}`,
      branch: hd.branch ? ` ${hd.branch}${hd.dirty ? ` ±${hd.dirty}` : ''}` : ' no git',
      context: `ctx ${Math.round(hd.percent)}%`,
      tokens: `${kfmt(hd.tokens)}/${kfmt(hd.window)}`,
      cost: p.budget > 0 ? `$${hd.today.toFixed(2)}/$${p.budget} today` : `$${hd.usd.toFixed(2)}`,
      lines: `+${hd.added} −${hd.removed}`,
      limits: limitText(hd.limits, now),
      time: `◷ ${dur(now - hd.startedAt)}`,
    }
    // Fit to the band: one-line form under NARROW_COLUMNS, and widgets dropped
    // (cost first, model last) until the widget line fits beside the crab.
    const columns = e.props.bodyColumns
    const isAutoCompact = !p.isCompact && columns < NARROW_COLUMNS
    const isCompact = p.isCompact || isAutoCompact
    const room = columns - (isCompact ? 12 : 14) - (saying && !isCompact ? saying.length + 6 : 0)
    const shown = fitWidgets(
      p.order.filter(
        w =>
          !p.hidden.includes(w) &&
          (w !== 'limits' || hd.limits.length > 0) &&
          (w !== 'lines' || hd.added + hd.removed > 0),
      ),
      segText,
      room,
      p.budget > 0 ? BUDGET_DROP_ORDER : DROP_ORDER,
    )

    const widgetLine =
      p.style === 'powerline' ? (
        <Text>
          {shown.map((w, i) => {
            const bg = segColor(w)
            const nextW = shown[i + 1]
            const nextBg = nextW ? segColor(nextW) : undefined
            return (
              <Text>
                <Text backgroundColor={bg} color={pal.fg} bold>
                  {` ${segText[w]} `}
                </Text>
                {nextBg ? (
                  <Text color={bg} backgroundColor={nextBg}>{'\uE0B0'}</Text>
                ) : (
                  <Text color={bg}>{'\uE0B0'}</Text>
                )}
              </Text>
            )
          })}
        </Text>
      ) : p.style === 'plain' ? (
        <Text>
          {shown.map((w, i) => (
            <Text>
              {i > 0 && <Text dimColor> │ </Text>}
              <Text color={segColor(w)} bold>{segText[w]}</Text>
            </Text>
          ))}
        </Text>
      ) : (
        <Text dimColor>{shown.map(w => segText[w]).join(' · ')}</Text>
      )

    // compact: one line
    if (isCompact) {
      return (
        <Box flexDirection="row">
          <Button key="pet" hotkey="p" plain onPress={() => petCrab($)}>
            <Text color={crabColor(hd, pal.shell)} bold>{`▐▛█▜▌${crabMark(hd, working, isPetted, isAsleep).padEnd(2)} `}</Text>
          </Button>
          {widgetLine}
          {isAutoCompact ? null : <Text> </Text>}
          {isAutoCompact ? null : (
            <Button key="expand" hotkey="c" label="⤢" onPress={() => savePrefs($, x => ({ ...x, isCompact: false }))} />
          )}
        </Box>
      )
    }

    const art = crabArt(c, hd, working, isPetted, isAsleep)

    // activity line
    const ctxBar = <Text color={ctxColor(hd.percent)}>{bar(hd.percent, 12)}</Text>
    const toolsText =
      hd.tools.length > 0
        ? hd.tools.map(t => (t.label ? `${t.tool}: ${t.label}` : t.tool)).join(' · ')
        : working
          ? 'thinking…'
          : 'idle'
    const agentsText =
      hd.agents.length > 0
        ? `  🦀×${hd.agents.length} ${hd.agents.map(a => a.type).join(', ')}`
        : ''

    const left = turnsLeft(hd.ctxHistory)

    // task line
    const done = hd.tasks.filter(t => t.status === 'completed').length
    const total = hd.tasks.length
    const current = hd.tasks.find(t => t.status === 'in_progress')
    const taskPct = total ? (done / total) * 100 : 0

    // band actions: a full button row, or icons at the end of the task line
    const actions = [
      { id: 'pet', hotkey: 'p', label: 'pet', icon: '♥', run: () => petCrab($) },
      { id: 'theme', hotkey: 't', label: `theme: ${p.theme}`, icon: '◐', run: () => savePrefs($, x => ({ ...x, theme: cycle(themeCycle(x), x.theme) })) },
      { id: 'style', hotkey: 's', label: `style: ${p.style}`, icon: '▤', run: () => savePrefs($, x => ({ ...x, style: cycle(STYLES, x.style) })) },
      { id: 'widgets', hotkey: 'w', label: 'widgets', icon: '☰', run: () => update($, crab, x => ({ ...x, isEditing: true })) },
      { id: 'compact', hotkey: 'c', label: 'compact', icon: '⤡', run: () => savePrefs($, x => ({ ...x, isCompact: true })) },
    ]
    const iconRow =
      p.isButtonsHidden && !c.isEditing
        ? actions.map(a => (
            <Button key={`i-${a.id}`} hotkey={a.hotkey} plain onPress={a.run}>
              {a.icon}
            </Button>
          ))
        : null

    // edit row
    const editRow = c.isEditing ? (
      <Box flexDirection="row">
        <Text dimColor>arrange: </Text>
        {p.order.map((w, i) => (
          <Button
            key={`w-${w}`}
            plain
            onPress={() => update($, crab, x => ({ ...x, selected: i }))}
          >
            <Text
              inverse={i === c.selected}
              color={p.hidden.includes(w) ? undefined : pal.seg[w]}
              dimColor={p.hidden.includes(w)}
            >
              {` ${p.hidden.includes(w) ? '○' : '●'} ${w} `}
            </Text>
          </Button>
        ))}
        <Text> </Text>
        <Button key="left" hotkey="a" label="◀" onPress={() => moveSelected($, -1)} />
        <Button key="right" hotkey="d" label="▶" onPress={() => moveSelected($, 1)} />
        <Button key="toggle" hotkey="v" label="show/hide" onPress={() => toggleSelected($)} />
        <Button key="done" hotkey="w" label="done" variant="primary" onPress={() => update($, crab, x => ({ ...x, isEditing: false }))} />
      </Box>
    ) : null

    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          <Button key="crab" plain onPress={() => petCrab($)}>
            <Text color={crabColor(hd, pal.shell)} bold={!isAsleep} dimColor={isAsleep}>{art.join('\n')}</Text>
          </Button>
          <Box flexDirection="column" flexGrow={1}>
            <Box flexDirection="row">
              {widgetLine}
              {saying ? <Text color={pal.accent} italic>{`  « ${saying} »`}</Text> : null}
            </Box>
            <Text wrap="truncate-end">
              {ctxBar}
              <Text dimColor>{` ${Math.round(hd.percent)}% `}</Text>
              {left !== undefined ? (
                <Text color={left <= 3 ? '#FFC107' : undefined} dimColor={left > 3}>{`~${left} turns left `}</Text>
              ) : null}
              <Text>{'⚙ '}</Text>
              <Text dimColor={!working && hd.tools.length === 0}>{toolsText}</Text>
              {working && hd.turnStartedAt > 0 ? <Text dimColor>{` ⏲ ${durS(now - hd.turnStartedAt)}`}</Text> : null}
              <Text color={pal.accent}>{agentsText}</Text>
            </Text>
            <Box flexDirection="row">
            <Box flexGrow={1}>
            <Text wrap="truncate-end">
              {total > 0 ? (
                <Text>
                  <Text color={pal.accent}>{bar(taskPct, 8)}</Text>
                  <Text>{` ✔ ${done}/${total}`}</Text>
                  {current ? <Text dimColor>{`  ▸ ${current.activeForm || current.subject}`}</Text> : null}
                </Text>
              ) : (
                <Text dimColor>no tasks yet</Text>
              )}
              {c.shells > 0 ? <Text color={pal.accent}>{`  🐚×${c.shells}`}</Text> : null}
            </Text>
            </Box>
            {iconRow}
            </Box>
          </Box>
        </Box>
        {editRow ??
          (iconRow ? null : (
            <Box flexDirection="row">
              {actions.map(a => (
                <Button key={`b-${a.id}`} hotkey={a.hotkey} label={a.label} onPress={a.run} />
              ))}
            </Box>
          ))}
      </Box>
    )
  })

}
