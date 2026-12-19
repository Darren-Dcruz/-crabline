import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const BAND = {
  plugin: 'crabline',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const

test('the crab draws its HUD and reacts to a pet, on every surface', async ($, on) => {
  on('command.register', () => ({ value: { command: 'crab' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 84000, window: 200000, percent: 42 }, rateLimits: [{ kind: 'five_hour', percentUsed: 62 }, { kind: 'seven_day', percentUsed: 31 }], cost: { usd: 1.23 } },
  }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('process.run', (_, e) => ({
    value: { exitCode: 0, stdout: e.argv.includes('branch') ? 'main\n' : ' M a.ts\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('tool.call', () => ({ result: {} }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1000 }))
  on('clock.every', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'TodoWrite', todos: [
    { content: 'a', status: 'completed', activeForm: 'Doing a' },
    { content: 'b', status: 'in_progress', activeForm: 'Doing b' },
  ] })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /Opus 5\.5/ }))?.text).toContain('Opus 5.5')
    expect((await ui.find({ type: 'Text', text: /main ±1/ }))?.text).toContain('main ±1')
    expect((await ui.find({ type: 'Text', text: /\$1\.23/ }))?.text).toContain('$1.23')
    expect((await ui.find({ type: 'Text', text: /1\/2/ }))?.text).toContain('✔ 1/2')
    expect((await ui.find({ type: 'Text', text: /5h 62%/ }))?.text).toContain('5h 62% · 7d 31%')
    await ui.press({ key: 'b-pet' })
    expect((await ui.find({ type: 'Text', text: /▗▟▛███▜▙▖/ }))?.text).toContain('♥')
    await ui.press({ key: 'b-widgets' })
    await ui.press({ key: 'right' })
    await ui.press({ key: 'done' })
    await ui.press({ key: 'b-theme' }) // claude → ocean → neon across the loop
    expect(JSON.stringify(await ui.find({ type: 'Text', text: /Opus/ }))).not.toContain('#D97757')
    await ui.unmount()
  }
})

test('a narrow band goes one-line and drops widgets, keeping the model', async ($, on) => {
  on('command.register', () => ({ value: { command: 'crab' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 84000, window: 200000, percent: 42 }, rateLimits: [], cost: { usd: 1.23 } },
  }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('process.run', () => ({
    value: { exitCode: 0, stdout: 'main\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1000 }))
  on('clock.every', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, bodyColumns: 40 } })
  expect((await ui.find({ type: 'Text', text: /▐▛█▜▌/ }))?.text).toContain('▐▛█▜▌')
  expect((await ui.find({ type: 'Text', text: /Opus 5\.5/ }))?.text).toContain('Opus 5.5')
  expect(await ui.find({ type: 'Text', text: /\$1\.23/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /5h/ })).toBeUndefined()
  await ui.unmount()
})

const DEFAULT = { order: [], hidden: [], theme: 'claude', style: 'powerline', isCompact: false, isButtonsHidden: false, custom: [], budget: 0 }

// A session at a fixed moment, with the crab's store seeded with `saved` prefs.
const NOW = Date.parse('2026-12-19T12:00:00Z')
type World = { now: number; percent?: number; usd?: number; diff?: string; toasts?: string[]; store?: Record<string, unknown> }
const seed = (on: Parameters<TestBody>[1], saved: unknown, clock: World) => {
  const store: Record<string, unknown> = clock.store ?? {}
  if (saved !== undefined) store.prefs = saved
  on('command.register', () => ({ value: { command: 'crab' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: NOW - 42 * 60_000,
      context: { tokens: 84000, window: 200000, percent: clock.percent ?? 42 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 62, resetsAt: new Date(NOW + 80 * 60_000).toISOString() }],
      cost: { usd: clock.usd ?? 1.23 },
    },
  }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('process.run', (_, e) => ({
    value: {
      exitCode: 0,
      stdout: e.argv.includes('--shortstat') ? (clock.diff ?? '') : 'main\n',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  on('tool.call', () => ({ result: {} }))
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', (_, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.toast', (_, e) => {
    clock.toasts?.push(e.text)
    return { value: undefined }
  })
  on('clock.now', () => ({ value: clock.now }))
  on('clock.every', () => ({ value: undefined }))
}

test('shows the session timer and when a usage limit resets', async ($, on) => {
  seed(on, undefined, { now: NOW })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /◷/ }))?.text).toContain('◷ 42m')
  expect((await ui.find({ type: 'Text', text: /5h/ }))?.text).toContain('5h 62% (1h20m)')
  await ui.unmount()
})

test('the 10th pet and finishing every task both get the heart', async ($, on) => {
  seed(on, undefined, { now: NOW })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  for (let i = 0; i < 10; i++) await ui.press({ key: 'b-pet' })
  expect((await ui.find({ type: 'Text', text: /favourite human/ }))?.text).toContain('10 pets')
  expect((await ui.find({ type: 'Text', text: /▗▟▛███▜▙▖/ }))?.text).toContain('♥')
  await ui.unmount()
})

test('celebrates when the last task is done', async ($, on) => {
  const clock = { now: NOW }
  seed(on, undefined, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'a', status: 'in_progress', activeForm: 'Doing a' }] })
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'a', status: 'completed', activeForm: 'Doing a' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /all tasks done/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /▗▟▛███▜▙▖/ }))?.text).toContain('♥')
  await ui.unmount()
})

test('the crab falls asleep when idle and wakes when petted', async ($, on) => {
  const clock = { now: NOW }
  seed(on, undefined, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  clock.now = NOW + 6 * 60_000
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /zZ/ }))?.text).toContain('zZ')
  await ui.press({ key: 'b-pet' })
  expect(await ui.find({ type: 'Text', text: /zZ/ })).toBeUndefined()
  await ui.unmount()
})

test('an unknown saved theme falls back, and hidden buttons keep their hotkeys as icons', async ($, on) => {
  seed(on, { order: ['model'], hidden: [], theme: 'sunset', style: 'nope', isCompact: false, isButtonsHidden: true }, { now: NOW })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(JSON.stringify(await ui.find({ type: 'Text', text: /Opus/ }))).toContain('#D97757')
    expect(await ui.find({ key: 'b-pet' })).toBeUndefined()
    await ui.press({ key: 'i-pet' })
    expect((await ui.find({ type: 'Text', text: /▗▟▛███▜▙▖/ }))?.text).toContain('♥')
    await ui.unmount()
  }
})

// One main turn, start to finish.
const turn = async ($: Parameters<TestBody>[0], id: string, clock?: World, ms = 0) => {
  await $.turn.start({ text: 'go', turnId: id })
  if (clock) clock.now += ms
  await $.turn.complete({ answer: '', durationMs: ms, isAborted: false, turnId: id, reason: 'answer' })
}

test('forecasts turns until the context is full, and starts over after a compact', async ($, on) => {
  const world: World = { now: NOW, percent: 40 }
  seed(on, undefined, world)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (const [i, pct] of [40, 50, 60].entries()) {
    world.percent = pct
    await turn($, `t${i}`)
  }
  let ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /turns left/ }))?.text).toContain('~4 turns left')
  await ui.unmount()
  world.percent = 20
  await turn($, 't3')
  ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /turns left/ })).toBeUndefined()
  await ui.unmount()
})

test('times the running turn and toasts when a long one ends', async ($, on) => {
  const world: World = { now: NOW, toasts: [] }
  seed(on, undefined, world)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 'long' })
  world.now += 75_000
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /⏲/ }))?.text).toContain('⏲ 1m15s')
  await ui.unmount()
  world.now += 105_000
  await $.turn.complete({ answer: '', durationMs: 180_000, isAborted: false, turnId: 'long', reason: 'answer' })
  expect(world.toasts).toContain('🦀 Done after 3m00s.')
  await turn($, 'short', world, 5_000)
  expect(world.toasts).toHaveLength(1)
})

test('shows uncommitted lines added and removed', async ($, on) => {
  seed(on, undefined, { now: NOW, diff: ' 2 files changed, 120 insertions(+), 45 deletions(-)\n' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /\+120/ }))?.text).toContain('+120 −45')
  await ui.unmount()
})

test('a daily budget adds up sessions, warns at 80% and turns red past it', async ($, on) => {
  const store: Record<string, unknown> = { spend: { day: '2026-12-19', sessions: { other: 3 } } }
  const world: World = { now: NOW, usd: 1.23, toasts: [], store }
  seed(on, { ...DEFAULT, budget: 5 }, world)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(world.toasts?.[0]).toContain('$4.23 of your $5 daily budget')
  let ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /\/\$5 today/ }))?.text).toContain('$4.23/$5 today')
  await ui.unmount()
  world.usd = 2.5
  await turn($, 't1')
  expect(world.toasts?.[1]).toContain('over your $5 budget')
  ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(JSON.stringify(await ui.find({ type: 'Text', text: /\/\$5 today/ }))).toContain('#FF5252')
  await ui.unmount()
  // A reload reports the same session again: it is not counted twice.
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /\/\$5 today/ }))?.text).toContain('$5.50/$5 today')
  await ui.unmount()
})

test('every 10th completed task finds a shell, kept across sessions', async ($, on) => {
  const store: Record<string, unknown> = { shells: { shells: 2, shellTicks: 9 } }
  seed(on, undefined, { now: NOW, store })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'a', status: 'completed', activeForm: 'Doing a' }] })
  expect(store.shells).toEqual({ shells: 3, shellTicks: 0 })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /🐚/ }))?.text).toContain('🐚×3')
  await ui.unmount()
})

test('a custom theme uses the given colors, with light text on dark ones', async ($, on) => {
  seed(on, { ...DEFAULT, theme: 'custom', custom: ['#112233', '#445566', 'nope'] }, { now: NOW })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    const model = JSON.stringify(await ui.find({ type: 'Text', text: /Opus/ }))
    expect(model).toContain('#112233')
    expect(model).toContain('#f5f5f5')
    await ui.unmount()
  }
})
