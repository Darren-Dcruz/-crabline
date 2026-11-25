# 🦀 crabline

A little pixel crab that lives above your Claude Code prompt and works as a heads-up display.

```
 ▐▛███▜▌      ◆ Opus 5.5  main ±3  ctx 42%  84k/200k  $1.23
▝▜█████▛▘    ████░░░░░░░░ 42% ⚙ Bash: Run tests
  ▘▘ ▝▝      ████░░░░ ✔ 2/5  ▸ Writing the parser
 [p] pet  [t] theme: claude  [s] style: powerline  [w] widgets  [c] compact
```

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
- **Active tools**: what's running right now (`Bash: Run tests`, `Edit: app.ts`).
- **Subagents**: running agents, shown as `+N` beside the crab.
- **Task progress**: done/total and the task in progress.
- **Widgets you can arrange**: model, git branch (with changed-file count), context, tokens, cost.
- **Styles**: `powerline` (needs a [Nerd Font](https://www.nerdfonts.com/)), `plain`, `minimal`.
- **Themes**: `claude`, `ocean`, `neon`, `forest`, `mono`.

The crab shuffles and waves while Claude works, and throws up his arms with a ♥ when you pet him.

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
/crab widgets model,branch,cost
/crab compact
/crab pet
/crab reset
```

Your theme, style and widget layout are saved across sessions.

## License

MIT
