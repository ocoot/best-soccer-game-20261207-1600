// Kancil Cup — players: team rosters, formations, and stamina.
// A player is a plain object; match.js owns the list, ai.js moves it.

import { PITCH, PLAYER, TEAMS } from './config.js';

const ROLES = ['GK', 'DF', 'DF', 'MF', 'MF', 'FW'];
const NAMES_HOME = ['Raka', 'Bimo', 'Agus', 'Dedi', 'Fajar', 'Kancil'];
const NAMES_AWAY = ['Beni', 'Made', 'Putu', 'Joko', 'Rian', 'Komodo'];

// Formation slots as fractions of the pitch, measured from the team's own
// goal line toward the opposing goal. Six-a-side: keeper, two defenders,
// two midfielders, one striker.
const FORMATION = [
  { role: 'GK', along: 0.045, across: 0.5 },
  { role: 'DF', along: 0.24, across: 0.28 },
  { role: 'DF', along: 0.24, across: 0.72 },
  { role: 'MF', along: 0.46, across: 0.3 },
  { role: 'MF', along: 0.46, across: 0.7 },
  { role: 'FW', along: 0.64, across: 0.5 },
];

function slotPosition(team, slot) {
  const x =
    team === 0
      ? PITCH.left + slot.along * PITCH.width
      : PITCH.right - slot.along * PITCH.width;
  const y = PITCH.top + slot.across * PITCH.height;
  return { x, y };
}

export function createPlayer(team, index) {
  const slot = FORMATION[index];
  const pos = slotPosition(team, slot);
  const names = team === 0 ? NAMES_HOME : NAMES_AWAY;
  return {
    team,
    index,
    number: index + 1,
    name: names[index],
    role: slot.role,
    x: pos.x,
    y: pos.y,
    homeX: pos.x,
    homeY: pos.y,
    vx: 0,
    vy: 0,
    facingX: team === 0 ? 1 : -1,
    facingY: 0,
    stamina: 100,
    hasBall: false,
    cooldown: 0,
    targetX: pos.x,
    targetY: pos.y,
    aiState: 'home',
    aiTimer: Math.random() * 0.1,
    holdTicks: 0,
    pressing: false,
    sprinting: false,
    tired: false,
  };
}

export function createTeams() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 6; i++) players.push(createPlayer(team, i));
  }
  return players;
}

  // The kickoff shape: the striker on the centre spot, the rest behind the ball.
export function resetToKickoff(players, kickingTeam) {
  for (const player of players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.hasBall = false;
    player.cooldown = 0;
    player.pressing = false;
    player.sprinting = false;
    player.facingX = player.team === 0 ? 1 : -1;
    player.facingY = 0;
    player.aiState = 'home';
    if (player.role === 'FW' && player.team === kickingTeam) {
      player.x = PITCH.centerX - (kickingTeam === 0 ? 26 : -26);
      player.y = PITCH.centerY;
    }
  }
}

// Sprinting drains stamina, pressing drains it slowly, jogging restores it.
// A tired player (stamina under 30) runs slower and shoots weaker.
export function updateStamina(player, dt) {
  if (player.sprinting) {
    player.stamina -= PLAYER.staminaDrainSprintPerSecond * dt;
  } else if (player.pressing) {
    player.stamina -= PLAYER.staminaDrainPressPerSecond * dt;
  } else if (Math.hypot(player.vx, player.vy) < 30) {
    player.stamina += PLAYER.staminaRegenIdlePerSecond * dt;
  } else {
    player.stamina += PLAYER.staminaRegenPerSecond * dt;
  }
  if (player.stamina < 0) player.stamina = 0;
  if (player.stamina > 100) player.stamina = 100;
  player.tired = player.stamina < 30;
}

// Current top speed for a player: tired legs are slower legs.
export function playerTopSpeed(player, sprinting) {
  let speed = PLAYER.walkSpeed;
  if (player.hasBall) speed = PLAYER.dribbleSpeed;
  if (sprinting && player.stamina > 1) speed *= PLAYER.sprintMultiplier;
  if (player.tired) speed *= 0.78;
  return speed;
}

export function teamOf(player) {
  return TEAMS[player.team];
}

export function teammatesOf(players, player) {
  return players.filter((p) => p.team === player.team && p !== player);
}

export function opponentsOf(players, player) {
  return players.filter((p) => p.team !== player.team);
}
