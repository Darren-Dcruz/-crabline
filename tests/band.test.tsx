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

// A session at a fixed moment, with the crab's store seeded with `saved` prefs.
const NOW = Date.parse('2026-12-19T12:00:00Z')
const seed = (on: Parameters<TestBody>[1], saved: unknown, clock: { now: number }) => {
  on('command.register', () => ({ value: { command: 'crab' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: NOW - 42 * 60_000,
      context: { tokens: 84000, window: 200000, percent: 42 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 62, resetsAt: new Date(NOW + 80 * 60_000).toISOString() }],
      cost: { usd: 1.23 },
    },
  }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('process.run', () => ({
    value: { exitCode: 0, stdout: 'main\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('tool.call', () => ({ result: {} }))
  on('store.get', () => ({ value: saved }))
  on('store.set', () => ({ value: undefined }))
  on('clock.now', () => ({ value: clock.now }))
  on('clock.every', () => ({ value: undefined }))
}

test('shows the session timer and when a usage limit resets', async ($, on) => {
  seed(on, undefined, { now: NOW })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /◷/ }))?.text).toContain('◷ 42m')
  expect((await ui.find({ type: 'Text', text: /5h/ }))?.text).toContain('5h 62% ↻1h20m')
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
