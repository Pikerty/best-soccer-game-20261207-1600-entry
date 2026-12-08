// Keyboard and mouse input. Movement keys are held state; pass, tackle,
// switch, pause, restart and mute are edge events consumed once per step.
// The mouse gives an aim point: moving it overrides pass and shot direction.

export function createInput(canvas) {
  const held = new Set();
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    shootHeld: false,
    passPressed: false,
    shootReleased: false,
    tacklePressed: false,
    switchPressed: false,
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    confirmPressed: false,
    aimX: 0,
    aimY: 0,
    aimActive: false,
    anyKey: false,
  };

  const MOVE_KEYS = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  function refreshMove() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const v = MOVE_KEYS[code];
      if (v) {
        x += v[0];
        y += v[1];
      }
    }
    const len = Math.hypot(x, y);
    input.moveX = len > 0 ? x / len : 0;
    input.moveY = len > 0 ? y / len : 0;
    input.sprint = held.has('ShiftLeft') || held.has('ShiftRight');
    input.shootHeld = held.has('KeyX') || held.has('KeyK') || mouseDown;
  }

  let mouseDown = false;

  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
    if (ev.repeat) return;
    input.anyKey = true;
    held.add(ev.code);
    if (ev.code === 'Space' || ev.code === 'KeyJ') input.passPressed = true;
    if (ev.code === 'KeyC' || ev.code === 'KeyL') input.tacklePressed = true;
    if (ev.code === 'KeyQ' || ev.code === 'Tab') input.switchPressed = true;
    if (ev.code === 'KeyP' || ev.code === 'Escape') input.pausePressed = true;
    if (ev.code === 'KeyR') input.restartPressed = true;
    if (ev.code === 'KeyM') input.mutePressed = true;
    if (ev.code === 'Enter') input.confirmPressed = true;
    refreshMove();
  });

  window.addEventListener('keyup', (ev) => {
    held.delete(ev.code);
    if ((ev.code === 'KeyX' || ev.code === 'KeyK') && !held.has('KeyX') && !held.has('KeyK')) {
      input.shootReleased = true;
    }
    refreshMove();
  });

  window.addEventListener('blur', () => {
    held.clear();
    mouseDown = false;
    refreshMove();
  });

  function toCanvas(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (ev) => {
    const p = toCanvas(ev);
    input.aimX = p.x;
    input.aimY = p.y;
    input.aimActive = true;
  });

  canvas.addEventListener('mousedown', (ev) => {
    const p = toCanvas(ev);
    input.aimX = p.x;
    input.aimY = p.y;
    input.aimActive = true;
    if (ev.button === 0) {
      mouseDown = true;
      input.anyKey = true;
      refreshMove();
    }
  });

  window.addEventListener('mouseup', (ev) => {
    if (ev.button === 0 && mouseDown) {
      mouseDown = false;
      input.shootReleased = true;
      refreshMove();
    }
  });

  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  return input;
}

// Clear one-step edge events after the world has consumed them.
export function consumeEdges(input) {
  input.passPressed = false;
  input.shootReleased = false;
  input.tacklePressed = false;
  input.switchPressed = false;
  input.pausePressed = false;
  input.restartPressed = false;
  input.mutePressed = false;
  input.confirmPressed = false;
  input.anyKey = false;
}
