// Kancil Cup — AI: a small finite-state machine per player.
// States: chase the ball, mark an opponent, support the attack, shoot when
// in range, and a goalkeeper that holds its line and dives at shots.
// Decisions run at 10 Hz; movement runs every frame toward the chosen target.

import { AI, BALL, GOAL, PITCH, PLAYER } from './config.js';
import { distance } from './physics.js';
import { opponentsOf, playerTopSpeed, teammatesOf } from './players.js';

function attackGoalX(team) {
  return team === 0 ? PITCH.right : PITCH.left;
}

function defendGoalX(team) {
  return team === 0 ? PITCH.left : PITCH.right;
}

// The best pass target for a carrier: the most open teammate up the pitch.
export function pickPassTarget(carrier, players) {
  const mates = teammatesOf(players, carrier).filter((m) => m.role !== 'GK');
  if (mates.length === 0) return null;
  const goalX = attackGoalX(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const forward = carrier.team === 0 ? mate.x - carrier.x : carrier.x - mate.x;
    let nearestOpponent = Infinity;
    for (const opp of opponentsOf(players, mate)) {
      nearestOpponent = Math.min(nearestOpponent, distance(opp.x, opp.y, mate.x, mate.y));
    }
    const openness = Math.min(nearestOpponent, 160);
    const progress = Math.max(0, forward);
    const goalDistance = Math.abs(goalX - mate.x);
    const score = openness * 1.4 + progress * 0.9 - goalDistance * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Where a supporting teammate should run: open space up the pitch.
function supportSpot(player, ball, players) {
  const goalX = attackGoalX(player.team);
  const dir = player.team === 0 ? 1 : -1;
  let x = player.homeX + dir * AI.supportSpread * 0.6;
  let y = player.homeY + (ball.y - PITCH.centerY) * 0.35;
  // Drift away from the nearest opponent so the lane stays open.
  for (const opp of opponentsOf(players, player)) {
    const d = distance(opp.x, opp.y, x, y);
    if (d < 70) {
      const push = 70 - d;
      const nx = (x - opp.x) / (d || 1);
      const ny = (y - opp.y) / (d || 1);
      x += nx * push;
      y += ny * push;
    }
  }
  x = Math.max(PITCH.left + 30, Math.min(PITCH.right - 30, x));
  y = Math.max(PITCH.top + 30, Math.min(PITCH.bottom - 30, y));
  if (player.team === 0) x = Math.min(x, goalX - 60);
  else x = Math.max(x, goalX + 60);
  return { x, y };
}

function nearestTo(players, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    const d = distance(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, dist: bestDist };
}

// One AI decision for one player: sets target and state, never moves directly.
export function decidePlayer(player, ball, players, dt) {
  player.aiTimer -= dt;
  if (player.aiTimer > 0) return;
  player.aiTimer = 1 / AI.decideHertz + Math.random() * 0.02;
  const goalX = attackGoalX(player.team);
  const ownGoalX = defendGoalX(player.team);
  const ballOwnedByUs = ball.owner && ball.owner.team === player.team;
  const ballOwnedByThem = ball.owner && ball.owner.team !== player.team;

  if (player.role === 'GK') {
    // The keeper holds the line between the ball and the goal mouth —
    // unless they hold the ball, in which case they distribute it upfield
    // after a short hold instead of standing on it forever.
    if (ball.owner === player) {
      player.holdTicks = (player.holdTicks ?? 0) + 1;
      if (player.holdTicks >= 8) {
        player.aiState = 'pass';
        player.holdTicks = 0;
      } else {
        player.aiState = 'keeper';
      }
      player.targetX = player.x;
      player.targetY = player.y;
      return;
    }
    player.holdTicks = 0;
    const t = Math.max(0, Math.min(1, Math.abs(ball.x - ownGoalX) / PITCH.width));
    const lineX = ownGoalX + (player.team === 0 ? 1 : -1) * (26 + t * AI.keeperAdvance);
    const mouthY = PITCH.centerY + (ball.y - PITCH.centerY) * 0.42;
    player.targetX = lineX;
    player.targetY = mouthY;
    player.aiState = 'keeper';
    return;
  }

  if (ballOwnedByUs) {
    if (ball.owner === player) {
      // With the ball: drive at goal, shoot in range, pass when pressed.
      const goalDist = Math.abs(goalX - player.x);
      const goalDy = Math.abs(PITCH.centerY - player.y);
      const angleOk = goalDy < 170 || goalDist > 320;
      const nearestOpp = nearestTo(opponentsOf(players, player), player.x, player.y);
      if (goalDist < AI.shootRange && angleOk && nearestOpp.dist > 40) {
        player.aiState = 'shoot';
      } else if (nearestOpp.dist < 46 && player.stamina > 25) {
        player.aiState = 'pass';
      } else if (goalDist < AI.dribbleGoalDistance && angleOk) {
        player.aiState = 'shoot';
      } else {
        player.aiState = 'dribble';
        player.targetX = goalX;
        player.targetY = PITCH.centerY + (player.y - PITCH.centerY) * 0.4;
      }
    } else {
      // Off the ball: run into space so the carrier has a lane.
      const spot = supportSpot(player, ball, players);
      player.targetX = spot.x;
      player.targetY = spot.y;
      player.aiState = 'support';
    }
    return;
  }

  if (ballOwnedByThem) {
    const carrier = ball.owner;
    const chasers = players
      .filter((p) => p.team === player.team && p.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y));
    if (chasers[0] === player) {
      player.targetX = carrier.x;
      player.targetY = carrier.y;
      player.aiState = 'chase';
      player.pressing = true;
    } else if (chasers[1] === player) {
      // Second man cuts the passing lane to the carrier's best target.
      const target = pickPassTarget(carrier, players);
      if (target) {
        player.targetX = (carrier.x + target.x) / 2;
        player.targetY = (carrier.y + target.y) / 2;
      } else {
        player.targetX = carrier.x;
        player.targetY = carrier.y;
      }
      player.aiState = 'mark';
      player.pressing = false;
    } else {
      // The rest drop toward their own goal, goal-side of the ball.
      const dir = player.team === 0 ? -1 : 1;
      player.targetX = player.homeX + dir * -40 + (ball.x - PITCH.centerX) * 0.25;
      player.targetY = player.homeY + (ball.y - PITCH.centerY) * 0.3;
      player.aiState = 'recover';
      player.pressing = false;
    }
    return;
  }

  // Loose ball: the nearest two chase it, the rest hold shape.
  const nearest = nearestTo(
    players.filter((p) => p.team === player.team && p.role !== 'GK'),
    ball.x,
    ball.y,
  );
  if (nearest.player === player) {
    player.targetX = ball.x + ball.vx * 0.12;
    player.targetY = ball.y + ball.vy * 0.12;
    player.aiState = 'chase';
    player.pressing = distance(player.x, player.y, ball.x, ball.y) < AI.pressDistance;
  } else {
    player.targetX = player.homeX + (ball.x - PITCH.centerX) * 0.2;
    player.targetY = player.homeY + (ball.y - PITCH.centerY) * 0.2;
    player.aiState = 'home';
    player.pressing = false;
  }
}

// Moves an AI player one frame toward its decision target.
export function moveAiPlayer(player, ball, dt, moveFn) {
  const distToBall = distance(player.x, player.y, ball.x, ball.y);
  const sprint =
    player.aiState === 'chase' &&
    player.stamina > 25 &&
    (distToBall > 130 || Boolean(ball.owner));
  player.sprinting = sprint;
  let speed = playerTopSpeed(player, sprint);
  if (player.aiState === 'dribble') speed = Math.min(speed, 205);
  if (player.aiState === 'keeper') speed = 235;
  moveFn(player, player.targetX, player.targetY, speed, dt);
}

// The keeper's dive: when a shot is flying at the goal, race the intercept.
export function updateKeeperDive(keeper, ball, dt, moveFn) {
  if (!ball.shotBy || ball.owner) return;
  // A slow ball rolling at the keeper is claimed, not watched.
  if (!ball.owner && ball.z < 26 && Math.hypot(ball.vx, ball.vy) < 220) {
    if (distance(keeper.x, keeper.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 8) {
      ball.owner = keeper;
      keeper.hasBall = true;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      ball.shotBy = null;
      ball.threatGoal = null;
      keeper.cooldown = 0.5;
      return;
    }
  }
  const ownGoalX = defendGoalX(keeper.team);
  const movingAtGoal =
    (keeper.team === 0 && ball.vx < -260) || (keeper.team === 1 && ball.vx > 260);
  if (!movingAtGoal || ball.z > GOAL.crossbarHeight + 14) return;
  const timeToLine = Math.abs((ownGoalX - ball.x) / (ball.vx || 1));
  if (timeToLine > 0.55) return;
  // The keeper reads the shot late and guesses the height: the dive
  // target carries an error, so a well-placed corner beats them.
  const interceptY = ball.y + ball.vy * timeToLine + (Math.random() * 2 - 1) * 34;
  if (Math.abs(interceptY - PITCH.centerY) > GOAL.halfHeight + 26) return;
  moveFn(keeper, ownGoalX + (keeper.team === 0 ? 14 : -14), interceptY, AI.keeperDiveSpeed, dt);
  // A diving keeper who reaches the ball palms it away.
  if (distance(keeper.x, keeper.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 2 && ball.z < 40) {
    const dir = keeper.team === 0 ? 1 : -1;
    ball.vx = dir * (300 + Math.random() * 160);
    ball.vy = (Math.random() * 2 - 1) * 320;
    ball.vz = 120 + Math.random() * 90;
    ball.shotBy = null;
    ball.threatGoal = null;
    keeper.cooldown = 0.6;
  }
}
