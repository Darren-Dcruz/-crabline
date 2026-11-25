import { expect, test } from 'claude-code/testing'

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
