# best-soccer-game-20261207-1600-entry

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Pikerty/best-soccer-game-20261207-1600-entry/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Pikerty/best-soccer-game-20261207-1600-entry/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

## Golden Boot FC

A complete 5-a-side soccer game that plays offline in a desktop browser from
its own static files. The whole pitch stays on one screen — both goals, two
numbered teams, the ball, a scoreboard and a 90:00 match clock — so every
moment reads at a glance.

You play **Golden Boot** (gold) against **River City** (teal). Matches last
90 real seconds. Shape the move instead of chasing the ball: your teammates
hold a formation that shifts with play and make support runs, while River
City presses, marks and shoots back at three difficulty levels. Goalkeepers
track the ball's angle, come off their line and dive at shots. Throw-ins,
corners, goal kicks, kick-offs after goals and a full-time screen with shots
and possession stats complete the match. Sound is synthesized in the browser
— kicks, whistles, post clangs and a crowd that swells on a goal.

## Controls

- **Move:** WASD or arrow keys (you control the nearest teammate; control
  switches automatically, or press **Q**)
- **Sprint:** Shift (drains the stamina bar)
- **Pass:** Space or J — aimed by your facing, or by the mouse
- **Shoot:** hold X, K or the mouse button to charge the shot-power meter,
  release to shoot
- **Tackle:** C or L — a standing poke up close, a slide tackle with Shift
- **Aim:** move the mouse to aim passes and shots
- **Pause:** P · **Restart:** R · **Mute:** M

## Run it

Serve the game locally and open it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

Build the hand-in dossier (copies `game/` and `screenshots/` to `out/` and
writes `out/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged deterministically with `?shot=cover`, `?shot=shot`,
`?shot=goal` and `?shot=fulltime` (see `shots.json`).
