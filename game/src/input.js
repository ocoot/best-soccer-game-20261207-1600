// Kancil Cup — input: keyboard and mouse mapped to named game actions.
// Gameplay code reads only these actions, never raw keys.

export const ACTIONS = {
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  shoot: ['Space', 'KeyK'],
  pass: ['KeyX'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pause: ['KeyP'],
  start: ['Enter'],
  demo: ['KeyM'],
  restart: ['KeyR'],
};

const SHIFT_TAP_MS = 260; // a quick Shift tap is a pass; holding Shift is a sprint

// Creates the input state. `canvas` is used to translate mouse pixels.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    moveX: 0,
    moveY: 0,
    sprintHeld: false,
    shootQueued: false,
    passQueued: false,
    pauseQueued: false,
    startQueued: false,
    demoQueued: false,
    restartQueued: false,
    mouseX: 0,
    mouseY: 0,
    mouseClicked: false,
    mouseClickX: 0,
    mouseClickY: 0,
    shiftDownAt: 0,
  };

  function isAction(code, action) {
    return ACTIONS[action].includes(code);
  }

  function refreshMove() {
    let x = 0;
    let y = 0;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    input.moveX = len > 0 ? x / len : 0;
    input.moveY = len > 0 ? y / len : 0;
    input.sprintHeld = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (isAction(event.code, 'shoot')) input.shootQueued = true;
    if (isAction(event.code, 'pass')) input.passQueued = true;
    if (isAction(event.code, 'pause')) input.pauseQueued = true;
    if (isAction(event.code, 'start')) input.startQueued = true;
    if (isAction(event.code, 'demo')) input.demoQueued = true;
    if (isAction(event.code, 'restart')) input.restartQueued = true;
    if (isAction(event.code, 'sprint') && input.shiftDownAt === 0) {
      input.shiftDownAt = performance.now();
    }
    input.keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    refreshMove();
  });

  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    if (isAction(event.code, 'sprint')) {
      const heldMs = performance.now() - input.shiftDownAt;
      input.shiftDownAt = 0;
      if (heldMs > 0 && heldMs < SHIFT_TAP_MS) input.passQueued = true;
    }
    refreshMove();
  });

  window.addEventListener('blur', () => {
    input.keys.clear();
    input.shiftDownAt = 0;
    refreshMove();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseClickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseClickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.mouseClicked = true;
  });

  return input;
}

// Clears the one-frame queued actions after the update step consumed them.
export function clearQueuedInput(input) {
  input.shootQueued = false;
  input.passQueued = false;
  input.pauseQueued = false;
  input.startQueued = false;
  input.demoQueued = false;
  input.restartQueued = false;
  input.mouseClicked = false;
}
