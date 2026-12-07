// Kancil Cup — main: the fixed-timestep loop and the wiring between
// input, AI, physics, and the match state machine.

import { CANVAS_HEIGHT, CANVAS_WIDTH, GOAL, PITCH, PLAYER } from './config.js';
import { createInput, clearQueuedInput } from './input.js';
import {
  beginKickoff,
  checkForGoal,
  createMatch,
  endMatch,
  startMatch,
  updateClock,
  updateMatchTimers,
} from './match.js';
import {
  movePlayerToward,
  passToTeammate,
  separatePlayers,
  shootWithElevation,
  tryTakeControl,
  tryTackle,
  updateBall,
} from './physics.js';
import { decidePlayer, moveAiPlayer, pickPassTarget, updateKeeperDive } from './ai.js';
import { playerTopSpeed, updateStamina } from './players.js';
import { renderGame } from './render.js';
import { playCheer, playKick, playWhistle, startCrowdMurmur, unlockAudio } from './audio.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const canvas = document.getElementById('game');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;
const ctx = canvas.getContext('2d');

const state = createMatch();
const input = createInput(canvas);

let last = performance.now() / 1000;
let acc = 0;
let activeSwitchTimer = 0;

function activePlayer() {
  return state.players[state.activeIndex];
}

function isHumanControlled(player) {
  return !state.demo && state.players[state.activeIndex] === player && player.team === 0;
}

// Switches the human's player: to the ball owner when we win it, or to the
// nearest outfielder when the ball is loose and our man is far away.
function updateActivePlayer(dt) {
  activeSwitchTimer -= dt;
  if (activeSwitchTimer > 0) return;
  activeSwitchTimer = 0.2;
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 0 && ball.owner.role !== 'GK') {
    state.activeIndex = state.players.indexOf(ball.owner);
    return;
  }
  if (!ball.owner) {
    let best = null;
    let bestDist = Infinity;
    for (const player of state.players) {
      if (player.team !== 0 || player.role === 'GK') continue;
      const d = Math.hypot(player.x - ball.x, player.y - ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    if (best) {
      const current = activePlayer();
      const currentDist = Math.hypot(current.x - ball.x, current.y - ball.y);
      if (bestDist < currentDist - 60) state.activeIndex = state.players.indexOf(best);
    }
  }
}

function driveHuman(dt) {
  const player = activePlayer();
  if (player.team !== 0) return;
  const sprinting = input.sprintHeld && player.stamina > 1;
  player.sprinting = sprinting;
  const speed = playerTopSpeed(player, sprinting);
  if (input.moveX !== 0 || input.moveY !== 0) {
    movePlayerToward(
      player,
      player.x + input.moveX * 80,
      player.y + input.moveY * 80,
      speed,
      dt,
    );
  } else {
    player.vx *= Math.max(0, 1 - 10 * dt);
    player.vy *= Math.max(0, 1 - 10 * dt);
  }
  const ball = state.ball;
  if (ball.owner !== player) return;
  if (input.passQueued) {
    const target = pickPassTarget(player, state.players);
    if (passToTeammate(ball, player, target)) {
      state.passes[0] += 1;
      playKick(0.35);
    }
  }
  if (input.shootQueued) {
    const goalX = PITCH.right;
    // Aim at the far corner, not the keeper's chest.
    const goalY =
      ball.y <= PITCH.centerY
        ? PITCH.centerY - (GOAL.halfHeight - 18)
        : PITCH.centerY + (GOAL.halfHeight - 18);
    let aimX = goalX;
    let aimY = goalY;
    if (input.moveX !== 0 || input.moveY !== 0) {
      aimX = ball.x + input.moveX * 420;
      aimY = ball.y + input.moveY * 420;
      // Blend the raw aim back toward the goal so wild shots stay plausible.
      aimX = aimX * 0.45 + goalX * 0.55;
      aimY = aimY * 0.45 + goalY * 0.55;
    }
    if (shootWithElevation(ball, player, aimX, aimY)) {
      state.shots[0] += 1;
      state.shake = Math.max(state.shake, 5);
      playKick(1);
    }
  }
}

// A mouse click on a teammate passes to them; a click anywhere else on the
// title screen kicks off.
function handleMouseClick() {
  if (!input.mouseClicked) return;
  if (state.phase === 'title') {
    unlockAudio();
    startMatch(state);
    playWhistle('short');
    startCrowdMurmur();
    return;
  }
  if (state.phase === 'fulltime') {
    startMatch(state);
    playWhistle('short');
    return;
  }
  if (state.phase !== 'play' || state.paused) return;
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 0 || state.demo) return;
  const passer = ball.owner;
  let best = null;
  let bestDist = 44;
  for (const mate of state.players) {
    if (mate.team !== 0 || mate === passer || mate.role === 'GK') continue;
    const d = Math.hypot(mate.x - input.mouseClickX, mate.y - input.mouseClickY);
    if (d < bestDist) {
      bestDist = d;
      best = mate;
    }
  }
  if (best && passToTeammate(ball, passer, best)) {
    state.passes[0] += 1;
    playKick(0.35);
  }
}

function updatePlay(dt) {
  updateClock(state, dt);
  if (state.phase !== 'play') return;
  updateActivePlayer(dt);
  // In demo mode every player is AI-driven; the human driver must not
  // damp the active player's velocity or the home carrier is handicapped.
  if (!state.demo) driveHuman(dt);
  // Everyone else thinks and moves.
  for (const player of state.players) {
    if (isHumanControlled(player)) continue;
    decidePlayer(player, state.ball, state.players, dt);
    if (player.aiState === 'shoot' && state.ball.owner === player) {
      const goalX = player.team === 0 ? PITCH.right : PITCH.left;
      // Pick a corner: the keeper covers the middle, corners score.
      const corner = Math.random() < 0.5 ? -1 : 1;
      const goalY = PITCH.centerY + corner * (GOAL.halfHeight - 18);
      if (shootWithElevation(state.ball, player, goalX, goalY)) {
        state.shots[player.team] += 1;
        state.shake = Math.max(state.shake, 4);
        playKick(0.9);
      }
      player.aiState = 'dribble';
    } else if (player.aiState === 'pass' && state.ball.owner === player) {
      const target = pickPassTarget(player, state.players);
      if (passToTeammate(state.ball, player, target)) {
        state.passes[player.team] += 1;
        playKick(0.35);
      }
      player.aiState = 'support';
    } else {
      moveAiPlayer(player, state.ball, dt, movePlayerToward);
    }
  }
  // Goalkeepers watch for shots and dive at them.
  for (const keeper of state.players.filter((p) => p.role === 'GK')) {
    updateKeeperDive(keeper, state.ball, dt, movePlayerToward);
  }
  updateBall(state.ball, dt);
  separatePlayers(state.players);
  tryTakeControl(state.ball, state.players);
  // Defenders press the carrier; the human's tackle is automatic on contact.
  for (const defender of state.players) {
    if (!state.ball.owner || defender.team === state.ball.owner.team) continue;
    if (isHumanControlled(defender)) {
      tryTackle(defender, state.ball, dt);
    } else if (defender.aiState === 'chase' || defender.pressing) {
      tryTackle(defender, state.ball, dt);
    }
  }
  // The passing lane: from whoever holds the ball to their best outlet.
  if (state.ball.owner) {
    const target = pickPassTarget(state.ball.owner, state.players);
    state.passLane = target ? { x: target.x, y: target.y } : null;
  } else {
    state.passLane = null;
  }
  // Stamina ticks for everyone on the pitch.
  for (const player of state.players) {
    if (player.cooldown > 0) player.cooldown -= dt;
    updateStamina(player, dt);
  }
  // A goal ends the phase; a golden-goal strike ends the match.
  if (checkForGoal(state)) {
    playWhistle('goal');
    playCheer(1);
  }
}

function update(dt) {
  updateMatchTimers(state, dt);
  if (input.pauseQueued && (state.phase === 'play' || state.paused)) {
    state.paused = !state.paused;
  }
  if (input.demoQueued && state.phase === 'title') {
    unlockAudio();
    state.demo = true;
    startMatch(state);
    playWhistle('short');
    startCrowdMurmur();
  }
  if (state.phase === 'title') {
    if (input.startQueued || input.mouseClicked) {
      unlockAudio();
      state.demo = false;
      startMatch(state);
      playWhistle('short');
      startCrowdMurmur();
    }
  } else if (state.phase === 'fulltime') {
    if (input.startQueued || input.restartQueued || input.mouseClicked) {
      state.demo = false;
      startMatch(state);
      playWhistle('short');
    }
  } else if (state.phase === 'kickoff') {
    state.kickoffTimer -= dt;
    // Nobody presses at the whistle: everyone walks back to their shape
    // while the kicking team sets up, so the kickoff is a real restart.
    for (const player of state.players) {
      if (isHumanControlled(player)) continue;
      movePlayerToward(player, player.homeX, player.homeY, 150, dt);
    }
    updateBall(state.ball, dt);
    if (state.kickoffTimer <= 0) state.phase = 'play';
  } else if (state.phase === 'goal') {
    updateBall(state.ball, dt);
    state.goalTimer -= dt;
    if (state.goalTimer <= 0) {
      if (state.goldenGoal) {
        endMatch(state);
        playWhistle('fulltime');
      } else {
        beginKickoff(state, state.goalScorer === 0 ? 1 : 0);
        playWhistle('short');
      }
    }
  } else if (state.phase === 'play' && !state.paused) {
    handleMouseClick();
    updatePlay(dt);
  } else {
    handleMouseClick();
  }
  clearQueuedInput(input);
}

// A read-only snapshot for the play-test driver: phase, score, clock, ball.
function publishSnapshot() {
  window.__match = {
    phase: state.phase,
    paused: state.paused,
    demo: state.demo,
    score: [state.score[0], state.score[1]],
    clock: Math.round(state.clock),
    period: state.period,
    goldenGoal: state.goldenGoal,
    winner: state.winner,
    ball: { x: Math.round(state.ball.x), y: Math.round(state.ball.y), z: Math.round(state.ball.z) },
    ballOwner: state.ball.owner ? `${state.ball.owner.team}:${state.ball.owner.index}` : null,
    passFlying: Boolean(state.ball.passTarget),
    ballSpeed: Math.round(Math.hypot(state.ball.vx, state.ball.vy)),
    goalScorer: state.goalScorer,
    shots: [state.shots[0], state.shots[1]],
    passes: [state.passes[0], state.passes[1]],
    players: state.players.map((p) => ({
      t: p.team,
      i: p.index,
      role: p.role,
      x: Math.round(p.x),
      y: Math.round(p.y),
      tx: Math.round(p.targetX),
      ty: Math.round(p.targetY),
      st: p.aiState,
      ball: p.hasBall,
      stam: Math.round(p.stamina),
    })),
  };
}

function frame(nowMs) {
  const now = nowMs / 1000;
  acc += Math.min(now - last, MAX_FRAME);
  last = now;
  while (acc >= STEP) {
    update(STEP);
    acc -= STEP;
  }
  renderGame(ctx, state);
  publishSnapshot();
  requestAnimationFrame(frame);
}

unlockAudio();
requestAnimationFrame(frame);
