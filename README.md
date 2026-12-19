<p align="center">
  <img src="assets/crab.svg" width="120" alt="crabline pixel crab">
</p>

<h1 align="center">crabline</h1>

<p align="center">A little pixel crab that lives above your Claude Code prompt and works as a heads-up display.</p>

<p align="center">
  <img src="assets/preview.svg" alt="crabline HUD preview: pixel crab beside powerline widgets, context bar, active tools and task progress">
</p>

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install crabline --marketplace Darren-Dcruz/-crabline
```

Answer `y` to add the marketplace, then press Enter to pick the user scope. The crab appears right away.

From a shell instead:

```
claude plugin install crabline --marketplace Darren-Dcruz/-crabline
```

In the desktop app: click **+** next to the prompt box → **Plugins** → **Add marketplace** with `Darren-Dcruz/-crabline` → **Add plugin**.

## What it shows

- **Context gauge**: a green → yellow → red bar. The crab gets nervous (`?`) past 70%, turns red (`!!`) past 90%, and suggests `/compact`.
- **Context forecast**: from how fast the context grew over recent turns, about how many turns are left (`~4 turns left`).
- **Active tools**: what's running right now (`Bash: Run tests`, `Edit: app.ts`), and how long the turn has been going (`⏲ 1m15s`). A turn over 2 minutes gets a toast when it ends.
- **Subagents**: running agents, shown as `+N` beside the crab.
- **Task progress**: done/total and the task in progress.
- **Usage limits**: how much of your 5-hour and 7-day plan limits you've used (`5h 62% (1h20m) · 7d 31%`) and when each one resets, with a warning at 90%. Shown on Claude subscriptions; hidden when there's nothing to report.
- **Session timer**: how long this session has been running (`◷ 42m`).
- **Lines changed**: uncommitted lines added and removed (`+120 −45`), from `git diff HEAD`. New untracked files aren't counted.
- **Daily budget**: `/crab budget 5` makes the cost widget show today's spend across all your sessions (`$4.23/$5 today`), warns at 80%, and turns red past it.
- **Shells**: every 10 tasks completed, the crab finds a shell (`🐚×3`). Your collection is kept across sessions.
- **Widgets you can arrange**: model, git branch (with changed-file count), lines changed, context, usage limits, tokens, cost, session time.
- **Fits any window**: in a narrow terminal the crab shrinks to one line, and widgets drop out (session time first, model last) so nothing gets cut off.
- **Styles**: `powerline` (needs a [Nerd Font](https://www.nerdfonts.com/)), `plain`, `minimal`.
- **Themes**: `claude`, `ocean`, `neon`, `forest`, `mono`, or your own: `/crab theme custom #ff7f50,#ffd166,#06d6a0`.

The crab shuffles and waves while Claude works, and throws up his arms with a ♥ when you pet him or every task is done. Leave him alone for 5 minutes and he dozes off (`zZ`).

## Interacting

Click the band or press `ctrl+x tab` to focus it, then:

| Key | Does |
| --- | --- |
| `p` | pet the crab (or click him) |
| `t` | next theme |
| `s` | next style |
| `w` | arrange widgets: `a` / `d` move the selected one, `v` show/hide, `w` done |
| `c` | compact one-line mode (and back) |

Or use the command:

```
/crab theme ocean
/crab style plain
/crab widgets model,branch,limits,cost
/crab theme custom #ff7f50,#ffd166,#06d6a0
/crab budget 5
/crab budget off
/crab compact
/crab buttons
/crab pet
/crab reset
```

`/crab buttons` shrinks the button row to small icons at the end of the task line, which frees a line; the hotkeys still work.

Your theme, style, widget layout and budget are saved across sessions.

## License

MIT
