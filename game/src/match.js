// Kancil Cup — match: the state machine, the clock, the score, goals,
// golden goal, and full time. One match, from kickoff to the final whistle.

import { EFFECTS, MATCH, PITCH, TEAMS } from './config.js';
import { detectGoalCrossing } from './physics.js';
import { createTeams, resetToKickoff } from './players.js';

export function createMatch() {
  return {
    phase: 'title', // title | kickoff | play | goal | fulltime
    paused: false,
    demo: false,
    score: [0, 0],
    clock: MATCH.durationSeconds,
    period: '1st HALF',
    goldenGoal: false,
    players: createTeams(),
    ball: freshBall(),
    activeIndex: 4, // the home midfielder the human drives
    goalTimer: 0,
    goalScorer: -1,
    kickoffTimer: 0,
    kickoffTeam: 0,
    crowdExcite: 0,
    crowdTimer: 0,
    shake: 0,
    confetti: [],
    trail: [],
    passLane: null,
    winner: -1, // -1 draw, 0 home, 1 away
    time: 0,
    shots: [0, 0],
    passes: [0, 0],
    possession: [0, 0],
    message: '',
    messageTimer: 0,
  };
}

function freshBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    passTarget: null,
    passFrom: null,
    shotBy: null,
    shotAt: null,
    threatGoal: null,
    lastTouch: null,
  };
}

export function startMatch(state) {
  state.score = [0, 0];
  state.clock = MATCH.durationSeconds;
  state.period = '1st HALF';
  state.goldenGoal = false;
  state.winner = -1;
  state.shots = [0, 0];
  state.passes = [0, 0];
  state.possession = [0, 0];
  state.confetti = [];
  state.trail = [];
  state.passLane = null;
  state.kickoffTeam = 0;
  state.crowdExcite = 0;
  beginKickoff(state, 0);
}

// Places everyone for a kickoff and holds the whistle for a beat.
export function beginKickoff(state, kickingTeam) {
  state.kickoffTeam = kickingTeam;
  resetToKickoff(state.players, kickingTeam);
  state.ball = freshBall();
  state.ball.x = PITCH.centerX;
  state.ball.y = PITCH.centerY;
  const striker = state.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  if (striker) {
    state.ball.owner = striker;
    striker.hasBall = true;
  }
  // The human starts on the ball when their team kicks off.
  if (kickingTeam === 0 && striker) {
    state.activeIndex = state.players.indexOf(striker);
  } else {
    state.activeIndex = state.players.findIndex((p) => p.team === 0 && p.role === 'MF' && p.index === 3);
    if (state.activeIndex < 0) state.activeIndex = 3;
  }
  state.phase = 'kickoff';
  state.kickoffTimer = MATCH.kickoffPauseSeconds;
  state.goalTimer = 0;
  state.passLane = null;
}

// A goal: the crowd erupts, the banner flies, confetti falls, then kickoff.
export function celebrateGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.goalScorer = scoringTeam;
  state.phase = 'goal';
  state.goalTimer = MATCH.goalCelebrationSeconds;
  state.crowdExcite = 1;
  state.crowdTimer = EFFECTS.confettiCount > 0 ? 3.5 : 0;
  state.shake = EFFECTS.shakeOnGoal;
  spawnConfetti(state);
  state.message = '';
  state.messageTimer = 0;
}

function spawnConfetti(state) {
  state.confetti = [];
  const colors = ['#ffd23e', '#ff5a5a', '#4fc3f7', '#ffffff', '#7CFC98', '#ff9de2'];
  for (let i = 0; i < EFFECTS.confettiCount; i++) {
    state.confetti.push({
      x: PITCH.centerX + (Math.random() * 2 - 1) * 260,
      y: PITCH.centerY - 60 + (Math.random() * 2 - 1) * 90,
      vx: (Math.random() * 2 - 1) * 90,
      vy: 40 + Math.random() * 130,
      size: 3 + Math.random() * 5,
      color: colors[i % colors.length],
      spin: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() * 2 - 1) * 9,
      life: 2.2 + Math.random() * 0.9,
    });
  }
}

function updateConfetti(state, dt) {
  for (const piece of state.confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 26 * dt;
    piece.spin += piece.spinSpeed * dt;
    piece.life -= dt;
  }
  state.confetti = state.confetti.filter((p) => p.life > 0 && p.y < PITCH.bottom + 40);
}

// The whistle: time is up. Level scores go to a 30-second golden goal.
export function endMatch(state) {
  state.phase = 'fulltime';
  state.winner = state.score[0] === state.score[1] ? -1 : state.score[0] > state.score[1] ? 0 : 1;
  state.crowdExcite = state.winner >= 0 ? 0.7 : 0.25;
  state.crowdTimer = 4;
  state.message = '';
  state.messageTimer = 0;
}

function startGoldenGoal(state) {
  state.goldenGoal = true;
  state.clock = MATCH.goldenGoalSeconds;
  state.period = 'GOLDEN GOAL';
  state.message = 'GOLDEN GOAL — next goal wins!';
  state.messageTimer = 3;
  beginKickoff(state, 1);
}

// One tick of the clock; called only while the ball is live.
export function updateClock(state, dt) {
  state.clock -= dt;
  if (state.clock <= 0) {
    if (state.goldenGoal) {
      state.clock = 0;
      endMatch(state);
    } else if (state.score[0] === state.score[1]) {
      startGoldenGoal(state);
    } else {
      state.clock = 0;
      endMatch(state);
    }
  }
  if (!state.goldenGoal) {
    state.period = state.clock > MATCH.durationSeconds / 2 ? '1st HALF' : '2nd HALF';
  }
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest}`;
}

export function teamName(team) {
  return TEAMS[team].name;
}

// Checks the ball against both goal lines after physics moved it.
export function checkForGoal(state) {
  const scorer = detectGoalCrossing(state.ball);
  if (scorer < 0) return false;
  celebrateGoal(state, scorer);
  return true;
}

// Per-frame match bookkeeping that is not physics: timers, crowd, shake.
export function updateMatchTimers(state, dt) {
  state.time += dt;
  if (state.crowdTimer > 0) {
    state.crowdTimer -= dt;
    if (state.crowdTimer <= 0) state.crowdExcite = 0;
  } else if (state.crowdExcite > 0.15) {
    state.crowdExcite = Math.max(0.15, state.crowdExcite - dt * 0.25);
  }
  if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - EFFECTS.shakeDecayPerSecond * dt);
  }
  if (state.messageTimer > 0) state.messageTimer -= dt;
  updateConfetti(state, dt);
  // The ball trail: a fading ribbon so a fast ball stays readable.
  if (state.ball && !state.ball.owner) {
    state.trail.push({ x: state.ball.x, y: state.ball.y, z: state.ball.z, life: 0.22 });
    if (state.trail.length > EFFECTS.trailLength) state.trail.shift();
  } else {
    state.trail.length = 0;
  }
  for (const point of state.trail) point.life -= dt;
  state.trail = state.trail.filter((p) => p.life > 0);
  // Possession clock: whoever holds the ball owns the second.
  if (state.ball.owner) {
    state.possession[state.ball.owner.team] += dt;
  }
}
