// Kancil Cup — render: everything the eye sees, drawn on one canvas.
// The HUD lives inside the canvas so it survives every screenshot.

import {
  BALL,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CROWD,
  GOAL,
  HUD_HEIGHT,
  PITCH,
  STADIUM_NAME,
  STAND_SIDE,
  TEAMS,
} from './config.js';
import { formatClock } from './match.js';
import { distance } from './physics.js';

// A small seeded generator so the crowd looks the same every match.
function mulberry32(seed) {
  let a = seed;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#f2e6c9', '#e2574c', '#4f8ef7', '#f7c948', '#7ed957', '#c77dff', '#ff9f43', '#e8e8e8'];

function buildCrowd() {
  const rng = mulberry32(20261207);
  const dots = [];
  const pushBand = (x0, y0, x1, y1) => {
    for (let y = y0 + 6; y < y1 - 4; y += CROWD.dotGap) {
      for (let x = x0 + 6; x < x1 - 4; x += CROWD.dotGap) {
        dots.push({
          x: x + (rng() - 0.5) * 6,
          y: y + (rng() - 0.5) * 5,
          color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
          phase: rng() * Math.PI * 2,
          r: 2.6 + rng() * 1.8,
        });
      }
    }
  };
  // Stands wrap the pitch on all four sides, below the HUD.
  pushBand(0, HUD_HEIGHT + 4, CANVAS_WIDTH, PITCH.top - 4);
  pushBand(0, PITCH.bottom + 4, CANVAS_WIDTH, CANVAS_HEIGHT - 4);
  pushBand(0, PITCH.top, STAND_SIDE, PITCH.bottom);
  pushBand(CANVAS_WIDTH - STAND_SIDE, PITCH.top, CANVAS_WIDTH, PITCH.bottom);
  return dots;
}

const CROWD_DOTS = buildCrowd();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(
      PITCH.left + (i * PITCH.width) / stripes,
      PITCH.top,
      PITCH.width / stripes + 1,
      PITCH.height,
    );
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.top);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4, 0, Math.PI * 2);
  ctx.fill();
  drawBox(ctx, 0);
  drawBox(ctx, 1);
}

function drawBox(ctx, side) {
  // side 0 = left goal, 1 = right goal. Penalty box, six-yard box, spot, arc.
  const boxDepth = 148;
  const boxHalf = 158;
  const sixDepth = 62;
  const sixHalf = 92;
  const arcRadius = 92;
  const x0 = side === 0 ? PITCH.left : PITCH.right;
  const dir = side === 0 ? 1 : -1;
  ctx.beginPath();
  ctx.rect(
    side === 0 ? x0 : x0 - boxDepth,
    PITCH.centerY - boxHalf,
    boxDepth,
    boxHalf * 2,
  );
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(
    side === 0 ? x0 : x0 - sixDepth,
    PITCH.centerY - sixHalf,
    sixDepth,
    sixHalf * 2,
  );
  ctx.stroke();
  // Penalty spot.
  const spotX = x0 + dir * 104;
  ctx.beginPath();
  ctx.arc(spotX, PITCH.centerY, 4, 0, Math.PI * 2);
  ctx.fill();
  // The arc outside the box: the short way around the penalty spot,
  // bulging away from the goal (through 0° on the left, 180° on the right).
  ctx.beginPath();
  const startAngle = side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2;
  const endAngle = side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2;
  ctx.arc(spotX, PITCH.centerY, arcRadius, startAngle, endAngle, false);
  ctx.stroke();
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? -1 : 1;
    const netX = side === 0 ? x0 - GOAL.depth : x0;
    // Net: a pale box behind the line with a mesh.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(netX, PITCH.centerY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let gx = netX + 5; gx < netX + GOAL.depth; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, PITCH.centerY - GOAL.halfHeight);
      ctx.lineTo(gx, PITCH.centerY + GOAL.halfHeight);
      ctx.stroke();
    }
    for (let gy = PITCH.centerY - GOAL.halfHeight + 6; gy < PITCH.centerY + GOAL.halfHeight; gy += 6) {
      ctx.beginPath();
      ctx.moveTo(netX, gy);
      ctx.lineTo(netX + GOAL.depth, gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0, PITCH.centerY - GOAL.halfHeight);
    ctx.lineTo(x0 + dir * GOAL.depth, PITCH.centerY - GOAL.halfHeight);
    ctx.lineTo(x0 + dir * GOAL.depth, PITCH.centerY + GOAL.halfHeight);
    ctx.lineTo(x0, PITCH.centerY + GOAL.halfHeight);
    ctx.stroke();
  }
}

function drawCrowd(ctx, state) {
  const excite = state.crowdExcite;
  for (const dot of CROWD_DOTS) {
    const jump = excite > 0.05 ? Math.abs(Math.sin(state.time * 7 + dot.phase)) * excite * 5 : 0;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stand boards: stadium name on the top stand.
  ctx.fillStyle = 'rgba(10,18,28,0.85)';
  ctx.fillRect(0, HUD_HEIGHT, CANVAS_WIDTH, 26);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${STADIUM_NAME}  •  KANCIL CUP  •  ${STADIUM_NAME}`, CANVAS_WIDTH / 2, HUD_HEIGHT + 13);
}

function drawPassLane(ctx, state) {
  const ball = state.ball;
  if (!ball.owner || state.phase !== 'play') return;
  const lane = state.passLane;
  if (lane) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(lane.x, lane.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(lane.x, lane.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (ball.passFrom) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    ctx.moveTo(ball.passFrom.x, ball.passFrom.y);
    ctx.lineTo(ball.x, ball.y - ball.z);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPlayer(ctx, player, state, isActive) {
  const team = TEAMS[player.team];
  const x = player.x;
  const y = player.y;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 11, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stamina ring under the active player; a small bar when tired.
  if (isActive) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (player.stamina / 100));
    ctx.stroke();
    ctx.strokeStyle = player.stamina < 30 ? '#ff5a5a' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 20, -Math.PI / 2 + Math.PI * 2 * (player.stamina / 100), Math.PI * 1.5);
    ctx.stroke();
    // Active marker.
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(x, y - 30);
    ctx.lineTo(x - 7, y - 40);
    ctx.lineTo(x + 7, y - 40);
    ctx.closePath();
    ctx.fill();
  } else if (player.stamina < 55) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 13, y + 17, 26, 4);
    ctx.fillStyle = player.stamina < 30 ? '#ff5a5a' : '#ffd23e';
    ctx.fillRect(x - 13, y + 17, 26 * (player.stamina / 100), 4);
  }
  // Kit: a solid disc with a trim ring, a facing tick, and a shirt number.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + player.facingX * 11, y + player.facingY * 11);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), x, y + 0.5);
  // Name tag for the active player only, so the sheet stays clean.
  if (isActive) {
    ctx.fillStyle = 'rgba(10,18,28,0.85)';
    const label = player.name.toUpperCase();
    const w = ctx.measureText(label).width + 12;
    roundRect(ctx, x - w / 2, y + 22, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText(label, x, y + 30.5);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  // Trail: a fading ribbon behind a fast ball.
  for (const point of state.trail) {
    ctx.fillStyle = `rgba(255,255,255,${(point.life / 0.22) * 0.4})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y - point.z, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The shadow shrinks as the ball rises — that is how a shot reads as high.
  const shadowScale = Math.max(0.35, 1 - ball.z / 160);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 8, 10 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c2733';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, BALL.radius, 0, Math.PI * 2);
  ctx.stroke();
  // Classic panels: a centre pentagon and seams.
  ctx.fillStyle = '#1c2733';
  ctx.beginPath();
  ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * 6.4, by + Math.sin(a) * 6.4, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConfetti(ctx, state) {
  for (const piece of state.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.spin);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
}

function drawHud(ctx, state) {
  // Top bar.
  ctx.fillStyle = '#0b1524';
  ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, HUD_HEIGHT - 2, CANVAS_WIDTH, 2);
  const cy = HUD_HEIGHT / 2;
  // Home side.
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(TEAMS[0].name, 468, cy - 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(String(state.score[0]), 500, cy + 1);
  // Clock in the middle.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const clockText = state.phase === 'fulltime' ? 'FT' : formatClock(state.clock);
  ctx.fillText(clockText, CANVAS_WIDTH / 2, cy - 8);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  const period = state.phase === 'fulltime' ? 'FULL TIME' : state.period;
  ctx.fillText(period, CANVAS_WIDTH / 2, cy + 20);
  // Away side.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(String(state.score[1]), CANVAS_WIDTH - 500, cy + 1);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(TEAMS[1].name, CANVAS_WIDTH - 468, cy - 1);
  // Possession arrow: a small triangle under the team with the ball.
  if (state.ball.owner) {
    const home = state.ball.owner.team === 0;
    ctx.fillStyle = '#ffd23e';
    const ax = home ? 512 : CANVAS_WIDTH - 512;
    ctx.beginPath();
    ctx.moveTo(ax, cy + 26);
    ctx.lineTo(ax - 6, cy + 18);
    ctx.lineTo(ax + 6, cy + 18);
    ctx.closePath();
    ctx.fill();
  }
  // Possession split, small, at the bar's right edge.
  const total = state.possession[0] + state.possession[1];
  if (total > 4) {
    const homeShare = Math.round((state.possession[0] / total) * 100);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fb2c8';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`POSSESSION ${homeShare}% – ${100 - homeShare}%`, CANVAS_WIDTH - 24, cy + 22);
  }
  // Demo badge.
  if (state.demo) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('DEMO — AI vs AI', 24, cy + 22);
  }
}

function drawCenterMessage(ctx, state) {
  if (state.messageTimer <= 0 || !state.message) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.messageTimer);
  ctx.fillStyle = 'rgba(10,18,28,0.88)';
  const w = ctx.measureText(state.message).width + 48;
  roundRect(ctx, CANVAS_WIDTH / 2 - w / 2, 92, w, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message, CANVAS_WIDTH / 2, 113);
  ctx.restore();
}

const GOAL_BANNER_POP = 0.35;

function drawGoalBanner(ctx, state) {
  if (state.phase !== 'goal') return;
  const team = TEAMS[state.goalScorer];
  const pop = 1 + 0.12 * Math.sin((GOAL_BANNER_POP - state.goalTimer) * 9);
  ctx.save();
  ctx.translate(CANVAS_WIDTH / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(10,18,28,0.82)';
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.fill();
  ctx.strokeStyle = team.kit;
  ctx.lineWidth = 4;
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.stroke();
  ctx.fillStyle = team.kit;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${team.name}  •  ${state.score[0]} – ${state.score[1]}`, 0, 34);
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,24,0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('MAKE.FUN  •  ORIGINAL ARCADE SOCCER', CANVAS_WIDTH / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('KANCIL CUP', CANVAS_WIDTH / 2, 228);
  ctx.fillStyle = '#cfe0ef';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('KANCIL FC  vs  KOMODO UNITED', CANVAS_WIDTH / 2, 292);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Six-a-side  •  3-minute match  •  Golden goal if level', CANVAS_WIDTH / 2, 330);
  const lines = [
    'Move — WASD / Arrow keys        Sprint — hold Shift (drains stamina)',
    'Pass — X or quick-tap Shift, or click a teammate',
    'Shoot — Space / K (aim with your movement keys)',
    'Pause — P        Demo (AI vs AI) — M',
  ];
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e8f0f8';
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_WIDTH / 2, 396 + i * 30));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 26px system-ui, sans-serif';
  const blink = Math.sin(state.time * 4) > -0.2;
  if (blink) ctx.fillText('Press Enter or click to kick off', CANVAS_WIDTH / 2, 548);
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,24,0.6)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 330);
  ctx.fillStyle = '#cfe0ef';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Press P to resume', CANVAS_WIDTH / 2, 384);
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,24,0.78)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].name}  ${state.score[0]} – ${state.score[1]}  ${TEAMS[1].name}`, CANVAS_WIDTH / 2, 240);
  ctx.fillStyle = state.winner >= 0 ? TEAMS[state.winner].kit : '#cfe0ef';
  ctx.font = 'bold 44px system-ui, sans-serif';
  const winnerLine =
    state.winner === -1 ? 'DRAW — nobody takes the cup' : `${TEAMS[state.winner].name} WINS THE KANCIL CUP`;
  ctx.fillText(winnerLine, CANVAS_WIDTH / 2, 316);
  ctx.fillStyle = '#cfe0ef';
  ctx.font = '19px system-ui, sans-serif';
  const total = state.possession[0] + state.possession[1];
  const homeShare = total > 0 ? Math.round((state.possession[0] / total) * 100) : 50;
  ctx.fillText(
    `Shots  ${state.shots[0]} – ${state.shots[1]}      Passes  ${state.passes[0]} – ${state.passes[1]}      Possession  ${homeShare}% – ${100 - homeShare}%`,
    CANVAS_WIDTH / 2,
    372,
  );
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 26px system-ui, sans-serif';
  const blink = Math.sin(state.time * 4) > -0.2;
  if (blink) ctx.fillText('Press Enter to play again', CANVAS_WIDTH / 2, 448);
}

function drawKickoffWhistle(ctx, state) {
  if (state.phase !== 'kickoff') return;
  ctx.fillStyle = 'rgba(10,18,28,0.7)';
  roundRect(ctx, CANVAS_WIDTH / 2 - 150, 96, 300, 36, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const kicker = TEAMS[state.kickoffTeam].name;
  ctx.fillText(`${state.goldenGoal ? 'GOLDEN GOAL — ' : ''}KICKOFF: ${kicker}`, CANVAS_WIDTH / 2, 115);
}

// The one entry point the loop calls each frame.
export function renderGame(ctx, state) {
  ctx.save();
  if (state.shake > 0.5) {
    ctx.translate((Math.random() * 2 - 1) * state.shake, (Math.random() * 2 - 1) * state.shake);
  }
  // Stands sit behind the pitch; the pitch covers the middle.
  ctx.fillStyle = '#12351d';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  drawCrowd(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPassLane(ctx, state);
  for (const player of state.players) {
    const isActive =
      state.phase !== 'title' &&
      state.players[state.activeIndex] === player &&
      !state.demo;
    drawPlayer(ctx, player, state, isActive);
  }
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawHud(ctx, state);
  drawCenterMessage(ctx, state);
  drawGoalBanner(ctx, state);
  drawKickoffWhistle(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.paused) drawPause(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  ctx.restore();
}
