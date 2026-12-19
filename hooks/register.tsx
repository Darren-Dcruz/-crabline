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

const ALL_WIDGETS: WidgetId[] = ['model', 'branch', 'context', 'limits', 'tokens', 'cost', 'time']
// When the band is too narrow, widgets are dropped in this order; model goes last.
const DROP_ORDER: WidgetId[] = ['time', 'cost', 'tokens', 'branch', 'limits', 'context', 'model']
// Below this many columns the crab switches to its one-line form by itself.
const NARROW_COLUMNS = 80
// The crab dozes off after this long with nothing happening.
const SLEEP_MS = 5 * 60_000
const THEMES: ThemeName[] = ['claude', 'ocean', 'neon', 'forest', 'mono']
const STYLES: LineStyle[] = ['powerline', 'plain', 'minimal']

const DEFAULT_PREFS: Prefs = {
  order: [...ALL_WIDGETS],
  hidden: [],
  theme: 'claude',
  style: 'powerline',
  isCompact: false,
  isButtonsHidden: false,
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
}

const hud = atom({ plugin: 'crabline', key: 'hud' } as const, EMPTY_HUD, {
  shape: 'hud-3',
})
const prefs = atom({ plugin: 'crabline', key: 'prefs' } as const, DEFAULT_PREFS, {
  shape: 'prefs-3',
})
const crab = atom({ plugin: 'crabline', key: 'crab' } as const, EMPTY_CRAB, {
  shape: 'crab-2',
})

// ── themes ───────────────────────────────────────────────────────────────

type Palette = {
  fg: string
  seg: Record<WidgetId, string>
  shell: string
  accent: string
}

const PALETTES: Record<ThemeName, Palette> = {
  claude: {
    fg: '#1a1a1a',
    seg: { model: '#D97757', branch: '#E8A87C', context: '#C15F3C', tokens: '#F0C9A8', cost: '#B5543A', limits: '#E07B5F', time: '#F5DCC4' },
    shell: '#D97757',
    accent: '#F0C9A8',
  },
  ocean: {
    fg: '#0b1d2a',
    seg: { model: '#4FC3F7', branch: '#81D4FA', context: '#29B6F6', tokens: '#B3E5FC', cost: '#0288D1', limits: '#4DD0E1', time: '#E1F5FE' },
    shell: '#4FC3F7',
    accent: '#B3E5FC',
  },
  neon: {
    fg: '#120018',
    seg: { model: '#FF4FD8', branch: '#B388FF', context: '#00E5FF', tokens: '#76FF03', cost: '#FFEA00', limits: '#FF9100', time: '#FFFFFF' },
    shell: '#FF4FD8',
    accent: '#00E5FF',
  },
  forest: {
    fg: '#0f1a0f',
    seg: { model: '#81C784', branch: '#A5D6A7', context: '#66BB6A', tokens: '#C5E1A5', cost: '#388E3C', limits: '#AED581', time: '#DCEDC8' },
    shell: '#81C784',
    accent: '#C5E1A5',
  },
  mono: {
    fg: '#111111',
    seg: { model: '#E0E0E0', branch: '#BDBDBD', context: '#9E9E9E', tokens: '#D6D6D6', cost: '#8A8A8A', limits: '#C4C4C4', time: '#F5F5F5' },
    shell: '#E0E0E0',
    accent: '#BDBDBD',
  },
}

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
      const left = Number.isFinite(at) && at > now ? ` ↻${dur(at - now)}` : ''
      return `${LIMIT_LABELS[l.kind] ?? l.kind} ${Math.round(l.pct)}%${left}`
    })
    .join(' · ')

const allDone = (tasks: readonly TaskItem[]): boolean =>
  tasks.length > 0 && tasks.every(t => t.status === 'completed')

// Fit the widgets to the room: drop them in DROP_ORDER until the line fits.
const fitWidgets = (
  shown: readonly WidgetId[],
  text: Record<WidgetId, string>,
  room: number,
): WidgetId[] => {
  const width = (ws: readonly WidgetId[]) => ws.reduce((n, w) => n + text[w].length + 3, 0)
  let ws = [...shown]
  for (const drop of DROP_ORDER) {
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
}

const refreshModel = async ($: EngineInterface) => {
  const model = prettyModel(await $.session.model())
  await update($, hud, hd => ({ ...hd, model }))
}

const refreshGit = async ($: EngineInterface) => {
  try {
    const b = await $.process.run(['git', 'branch', '--show-current'], { timeoutMs: 3000 })
    if (b.exitCode !== 0) {
      await update($, hud, hd => ({ ...hd, branch: '', dirty: 0 }))
      return
    }
    const s = await $.process.run(['git', 'status', '--porcelain'], { timeoutMs: 3000 })
    const dirty = s.exitCode === 0 ? s.stdout.split('\n').filter(l => l.trim()).length : 0
    const branch = b.stdout.trim() || 'detached'
    await update($, hud, hd => ({ ...hd, branch, dirty }))
  } catch {
    await update($, hud, hd => ({ ...hd, branch: '', dirty: 0 }))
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
      await update($, prefs, () => ({
        ...DEFAULT_PREFS,
        ...saved,
        order,
        // A stored name this version doesn't know would leave the band without colors.
        theme: THEMES.includes(saved.theme as ThemeName) ? (saved.theme as ThemeName) : DEFAULT_PREFS.theme,
        style: STYLES.includes(saved.style as LineStyle) ? (saved.style as LineStyle) : DEFAULT_PREFS.style,
      }))
    }

    await $.command.register({
      name: 'crab',
      description:
        'Claude crab HUD: /crab theme <claude|ocean|neon|forest|mono> · style <powerline|plain|minimal> · widgets <a,b,c> · compact · buttons · pet · reset',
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
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    isWorking = false
    await wake($)
    await update($, hud, hd => ({ ...hd, tools: [] }))
    await Promise.all([refreshUsage($), refreshModel($), refreshGit($)])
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
      const wasDone = allDone((await read($, hud)).tasks)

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

      if (!wasDone && allDone((await read($, hud)).tasks)) await cheer($, 'all tasks done! ♥', 6000)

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
      if (!THEMES.includes(arg as ThemeName)) return { text: `Themes: ${THEMES.join(', ')}` }
      await savePrefs($, p => ({ ...p, theme: arg as ThemeName }))
      return { text: `🦀 Theme: ${arg}` }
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
        'Usage: /crab theme <name> | style <powerline|plain|minimal> | widgets model,branch,context,limits,tokens,cost,time | compact | buttons | pet | reset\n' +
        'In the band (click it or ctrl+x tab): p pet · t theme · s style · w arrange widgets · c compact',
    }
  })

  // ── drawing ────────────────────────────────────────────────────────────

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const [hd, p, c] = await Promise.all([read($, hud), read($, prefs), read($, crab)])
    const pal = PALETTES[p.theme]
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
      cost: `$${hd.usd.toFixed(2)}`,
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
      p.order.filter(w => !p.hidden.includes(w) && (w !== 'limits' || hd.limits.length > 0)),
      segText,
      room,
    )

    const widgetLine =
      p.style === 'powerline' ? (
        <Text>
          {shown.map((w, i) => {
            const bg = pal.seg[w]
            const nextW = shown[i + 1]
            const nextBg = nextW ? pal.seg[nextW] : undefined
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
              <Text color={pal.seg[w]} bold>{segText[w]}</Text>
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

    // task line
    const done = hd.tasks.filter(t => t.status === 'completed').length
    const total = hd.tasks.length
    const current = hd.tasks.find(t => t.status === 'in_progress')
    const taskPct = total ? (done / total) * 100 : 0

    // band actions: a full button row, or icons at the end of the task line
    const actions = [
      { id: 'pet', hotkey: 'p', label: 'pet', icon: '♥', run: () => petCrab($) },
      { id: 'theme', hotkey: 't', label: `theme: ${p.theme}`, icon: '◐', run: () => savePrefs($, x => ({ ...x, theme: cycle(THEMES, x.theme) })) },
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
              <Text>{'⚙ '}</Text>
              <Text dimColor={!working && hd.tools.length === 0}>{toolsText}</Text>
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
