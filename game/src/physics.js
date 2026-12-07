// Kancil Cup — physics: ball and player movement, friction, collisions,
// passing, shooting with elevation, and goal detection. No rendering here.

import { BALL, GOAL, PITCH, PLAYER } from './config.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

// Keeps a player inside the pitch (goalkeepers may step into their goal mouth).
export function clampPlayerToPitch(player) {
  const r = PLAYER.radius;
  player.x = clamp(player.x, PITCH.left + r, PITCH.right - r);
  player.y = clamp(player.y, PITCH.top + r, PITCH.bottom - r);
}

// Moves a player toward a target at the given speed, with acceleration feel.
export function movePlayerToward(player, targetX, targetY, speed, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    player.vx *= Math.max(0, 1 - 10 * dt);
    player.vy *= Math.max(0, 1 - 10 * dt);
    return;
  }
  const wantVx = (dx / dist) * speed;
  const wantVy = (dy / dist) * speed;
  const k = Math.min(1, (PLAYER.accel * dt) / Math.max(1, Math.hypot(wantVx - player.vx, wantVy - player.vy)));
  player.vx += (wantVx - player.vx) * k;
  player.vy += (wantVy - player.vy) * k;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.facingX = dx / dist;
  player.facingY = dy / dist;
  clampPlayerToPitch(player);
}

// Pushes two overlapping players apart so the pack never collapses.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampPlayerToPitch(a);
        clampPlayerToPitch(b);
      }
    }
  }
}

// Advances the ball one step: rolling friction, airborne gravity, wall bounces.
export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its owner.
    const owner = ball.owner;
    const ahead = PLAYER.radius + BALL.radius + 3;
    ball.x = owner.x + owner.facingX * ahead;
    ball.y = owner.y + owner.facingY * ahead;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return;
  }
  const friction = ball.z > 1 ? BALL.airFriction : BALL.rollingFriction;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * BALL.bounceDamp;
      if (Math.abs(ball.vz) < 30) ball.vz = 0;
    }
  }
  bounceBallOffWalls(ball);
}

function bounceBallOffWalls(ball) {
  const r = BALL.radius;
  const inMouth =
    Math.abs(ball.y - PITCH.centerY) < GOAL.halfHeight && ball.z < GOAL.crossbarHeight;
  if (ball.x < PITCH.left + r) {
    if (inMouth) return; // the ball may cross the goal line inside the mouth
    ball.x = PITCH.left + r;
    ball.vx = Math.abs(ball.vx) * 0.72;
  }
  if (ball.x > PITCH.right - r) {
    if (inMouth) return;
    ball.x = PITCH.right - r;
    ball.vx = -Math.abs(ball.vx) * 0.72;
  }
  if (ball.y < PITCH.top + r) {
    ball.y = PITCH.top + r;
    ball.vy = Math.abs(ball.vy) * 0.72;
  }
  if (ball.y > PITCH.bottom - r) {
    ball.y = PITCH.bottom - r;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }
}

// Gives a free ball to the nearest player inside the control radius.
export function tryTakeControl(ball, players) {
  if (ball.owner) return;
  if (ball.z > 26) return; // too high to trap
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 620) return; // too hot to trap; the keeper may still save it
  let best = null;
  let bestDist = PLAYER.controlRadius;
  for (const player of players) {
    if (player.cooldown > 0) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best) {
    ball.owner = best;
    best.hasBall = true;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
  }
}

// A pass from the owner to a teammate: the ball travels, it never teleports.
// `target` is the receiving player; the ball leads their run.
export function passToTeammate(ball, passer, target) {
  if (!target || target === passer) return false;
  const leadX = target.x + target.vx * BALL.passLeadSeconds;
  const leadY = target.y + target.vy * BALL.passLeadSeconds;
  const dx = leadX - ball.x;
  const dy = leadY - ball.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 8) return false;
  const speed = Math.min(BALL.passSpeed + dist * 0.55, 760);
  ball.owner = null;
  passer.hasBall = false;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = 42;
  ball.z = 0;
  ball.passTarget = target;
  ball.passFrom = { x: passer.x, y: passer.y };
  ball.lastTouch = passer;
  return true;
}

// A shot toward the opposing goal with elevation: the ball rises, its shadow
// shrinks, and it falls back to the turf. Power and accuracy scale with stamina.
export function shootWithElevation(ball, shooter, aimX, aimY) {
  const staminaFactor = 0.72 + 0.28 * (shooter.stamina / 100);
  const goalX = shooter.team === 0 ? PITCH.right : PITCH.left;
  const dx = aimX - ball.x;
  const dy = aimY - ball.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return false;
  // Aim error grows when tired or shooting from far out.
  const error = (1 - staminaFactor) * 18 + Math.min(12, dist * 0.015);
  const miss = (Math.random() * 2 - 1) * error;
  const nx = dx / dist;
  const ny = dy / dist;
  const px = -ny;
  const py = nx;
  const speed =
    (BALL.shootMinSpeed + Math.random() * (BALL.shootMaxSpeed - BALL.shootMinSpeed)) *
    staminaFactor;
  const rise =
    BALL.shootElevationMin +
    Math.random() * (BALL.shootElevationMax - BALL.shootElevationMin);
  ball.owner = null;
  shooter.hasBall = false;
  ball.vx = (nx + px * (miss / dist)) * speed;
  ball.vy = (ny + py * (miss / dist)) * speed;
  ball.vz = rise;
  ball.z = 0;
  ball.shotBy = shooter;
  ball.shotAt = { x: ball.x, y: ball.y };
  ball.lastTouch = shooter;
  ball.passTarget = null;
  // Remember which goal this shot threatens, for the keeper's dive.
  ball.threatGoal = goalX;
  return true;
}

// Which team scored, if the ball crossed a line: 0 = home (attacks right),
// 1 = away (attacks left). Returns -1 when there is no goal.
export function detectGoalCrossing(ball) {
  if (ball.z >= GOAL.crossbarHeight) return -1;
  if (Math.abs(ball.y - PITCH.centerY) >= GOAL.halfHeight - 2) return -1;
  if (ball.x <= PITCH.left - 2) return 1; // away attacks left
  if (ball.x >= PITCH.right + 2) return 0; // home attacks right
  return -1;
}

// A defender's tackle: close in, pressing, and the steal lands on a timer.
export function tryTackle(defender, ball, dt) {
  if (!ball.owner || ball.owner.team === defender.team) return false;
  if (defender.cooldown > 0) return false;
  const owner = ball.owner;
  if (distance(defender.x, defender.y, owner.x, owner.y) > PLAYER.tackleRange) return false;
  const tired = owner.stamina < 35;
  const chance = PLAYER.tackleStealPerSecond * dt * (tired ? 1.5 : 1);
  if (Math.random() < chance) {
    ball.owner = defender;
    defender.hasBall = true;
    owner.hasBall = false;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    defender.cooldown = PLAYER.tackleCooldownSeconds;
    return true;
  }
  defender.cooldown = 0.25;
  return false;
}
