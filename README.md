# Kancil Cup — Kancil FC vs Komodo United

An original arcade soccer game for the make.fun bounty
**best-soccer-game-20261207-1600** ("Make the best soccer game").

Six-a-side, top-down, vanilla Canvas 2D — no engine, no library, no network.
Play it offline in desktop Chrome: `node serve.ts`, then open
http://localhost:8080.

## The match

- **Kancil FC** (orange) vs **Komodo United** (teal), at the fictional
  Stadion Rimba Raya. 3-minute match, golden goal if level at full time.
- Full pitch markings: boundary, halfway line, centre circle, penalty boxes,
  six-yard boxes, penalty spots and arcs. Two goals with nets.
- Passing with visible lanes, pressing and tackles, stamina that rewards
  build-up over chasing, shots that rise (the shadow shrinks as the ball
  climbs), a diving goalkeeper, and a crowd that erupts on every goal.

## Controls

| Action | Keys |
| --- | --- |
| Move | WASD / arrow keys |
| Sprint (drains stamina) | hold Shift |
| Pass | X, quick-tap Shift, or click a teammate |
| Shoot | Space / K (aim with the movement keys) |
| Pause | P |
| Demo (AI vs AI) | M |
| Kick off / play again | Enter or click |

## Layout

```
game/
  index.html        shell + canvas mount
  src/
    config.js       pitch, teams, match rules, tuning
    input.js        keyboard + mouse mapped to actions
    physics.js      ball/player movement, pass, shoot, goals
    players.js      rosters, formations, stamina
    ai.js           opponent FSM, support runs, keeper dives
    match.js        match state machine, clock, score, full time
    render.js       pitch, players, ball, crowd, HUD
    audio.js        synthesized Web Audio: kick, whistle, crowd
    main.js         fixed-timestep loop + wiring
main.ts             hand-in program (Node 22, stdlib only)
serve.ts            local play-test server
```

## Hand-in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the kit's vendored `vendor/makefun-game.ts`.

## Licence

SPDX-License-Identifier: MIT — see LICENSE.
