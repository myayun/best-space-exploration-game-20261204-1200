# Vela Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/myayun/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/myayun/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Entry for the [Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200) competition on make.fun.

Vela Drift is an original space exploration game: pilot the survey ship *Meridian* across a 2600×1900 chart of the Silent Reach, thrust and drift on a fuel budget (drifting is free, thrust is not), scan eight of twelve planets and sites into the discovery log, dodge asteroid fields and a drifting solar storm, feel the ringed giant Aurelia bend your course, and bring the completed chart home to Haven Dock. Farther worlds pay more survey data — if your fuel lasts the leg. The instruments price every next leg in fuel, so the route is always a decision.

The game is plain static files under `game/` with no build step and no network requests. Serve it locally with `node serve.ts`, then open http://localhost:8080. Fly with WASD/arrows or hold the mouse to steer, Shift boosts, Space brakes, E scans, click sets a waypoint, P pauses, R restarts, M mutes. `main.ts` hands the game in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.

Screenshots in `screenshots/` are real renders of the game's own code, captured headlessly from `?shot=start&seed=7`, `?shot=play&seed=7`, `?shot=scan&seed=7` and `?shot=end&seed=7` (see `shots.json`).

License: MIT (see LICENSE).
