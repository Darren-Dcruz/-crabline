# Changelog

## 0.4.1
- The usage limits reset time is shown in parentheses (`5h 45% (1h02m)`): the `↻` mark drew wide in some fonts and overlapped the next character.

## 0.4.0
- **Context forecast**: `~4 turns left`, from how fast the context grew over recent turns; starts over after a compact.
- **Turn timer**: `⏲ 1m15s` while Claude works, and a toast when a turn over 2 minutes ends.
- **Lines changed** widget: uncommitted `+120 −45`.
- **Daily budget**: `/crab budget 5` tracks today's spend across sessions, warns at 80% and turns red past it.
- **Shells**: the crab finds a 🐚 every 10 completed tasks, kept across sessions.
- **Custom theme**: `/crab theme custom #hex,#hex,…`, with light or dark text picked to suit the colors.

## 0.3.0
- **Session timer** widget (`◷ 42m`).
- The usage limits widget shows **when each limit resets** (`5h 62% ↻1h20m`).
- **`/crab buttons`** shrinks the button row to icons on the task line; hotkeys keep working.
- The crab **dozes off** (`zZ`) after 5 idle minutes and **celebrates** when every task is done.
- Fixed: the 10th pet now gets its ♥; `/crab pet` behaves like pressing `p`; an unknown saved theme or style no longer breaks the band.

## 0.2.0
- New **usage limits** widget: 5-hour and 7-day plan usage, with a warning at 90%.
- The HUD **fits narrow terminals**: one-line crab under 80 columns, and widgets drop out (cost first, model last) instead of being cut off.
- Plugin **icon**.

## 0.1.0
- First release: interactive pixel crab with context gauge, active tools, subagents, task progress, arrangeable widgets, powerline/plain/minimal styles and five themes.
