// Pilot input: keyboard, mouse steering, wheel throttle and touch controls.
// One shape out — {pitch, roll, throttleDelta, brake} plus one-shot actions.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const state = {
    pitch: 0, roll: 0, throttleDelta: 0, brake: false,
    mouseSteer: null,      // {x, y} in -1..1 while the mouse is held
    touchStick: null,      // {id, ox, oy, x, y}
    touchThrottle: null,   // 0..1 while the slider is touched
    usingTouch: false,
  };

  const ACTION_KEYS = {
    Space: 'drop', Enter: 'confirm', KeyP: 'pause', Escape: 'pause',
    KeyM: 'mute', KeyH: 'help', KeyR: 'restartKey',
  };

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action && hooks.onAction) hooks.onAction(action);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }
  function onKeyUp(event) { keys.delete(event.code); }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
      px: event.clientX - rect.left,
      py: event.clientY - rect.top,
      w: rect.width, h: rect.height,
    };
  }

  function onPointerDown(event) {
    canvas.setPointerCapture?.(event.pointerId);
    const p = pointerPos(event);
    if (event.pointerType === 'touch') {
      state.usingTouch = true;
      // Right strip is the throttle slider; bottom-right corner is DROP.
      if (p.x > 0.86) {
        state.touchThrottle = 1 - Math.max(0, Math.min(1, (p.y - 0.18) / 0.56));
        hooks.onTouchThrottle?.(state.touchThrottle);
        return;
      }
      if (p.x > 0.68 && p.y > 0.72) { hooks.onAction?.('drop'); return; }
      state.touchStick = { id: event.pointerId, ox: p.px, oy: p.py, x: 0, y: 0 };
      return;
    }
    if (event.button === 0) {
      // A click is both: steer while held; a quick tap drops a pod.
      state.mouseSteer = { x: (p.x - 0.5) * 2, y: (p.y - 0.5) * 2, since: performance.now(), moved: 0 };
      hooks.onPointer?.(p, 'down');
    }
  }

  function onPointerMove(event) {
    const p = pointerPos(event);
    if (event.pointerType === 'touch') {
      if (state.touchStick && event.pointerId === state.touchStick.id) {
        const stick = state.touchStick;
        stick.x = Math.max(-1, Math.min(1, (p.px - stick.ox) / 70));
        stick.y = Math.max(-1, Math.min(1, (p.py - stick.oy) / 70));
      } else if (p.x > 0.86 && state.touchThrottle !== null) {
        state.touchThrottle = 1 - Math.max(0, Math.min(1, (p.y - 0.18) / 0.56));
        hooks.onTouchThrottle?.(state.touchThrottle);
      }
      return;
    }
    if (state.mouseSteer) {
      const nx = (p.x - 0.5) * 2, ny = (p.y - 0.5) * 2;
      state.mouseSteer.moved += Math.abs(nx - state.mouseSteer.x) + Math.abs(ny - state.mouseSteer.y);
      state.mouseSteer.x = nx;
      state.mouseSteer.y = ny;
    }
    hooks.onPointer?.(p, 'move');
  }

  function onPointerUp(event) {
    if (event.pointerType === 'touch') {
      if (state.touchStick && event.pointerId === state.touchStick.id) state.touchStick = null;
      if (pointerPos(event).x > 0.86) state.touchThrottle = null;
      return;
    }
    if (state.mouseSteer) {
      const held = performance.now() - state.mouseSteer.since;
      if (held < 240 && state.mouseSteer.moved < 0.12) hooks.onAction?.('drop');
      state.mouseSteer = null;
    }
    hooks.onPointer?.(pointerPos(event), 'up');
  }

  function onWheel(event) {
    event.preventDefault();
    hooks.onWheel?.(event.deltaY < 0 ? 0.06 : -0.06);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // Read the merged control axes for this frame.
  function read() {
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) pitch += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyR')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyF')) throttleDelta -= 1;

    if (state.mouseSteer) {
      roll += clampAxis(state.mouseSteer.x * 1.25);
      pitch += clampAxis(-state.mouseSteer.y * 1.25);
    }
    if (state.touchStick) {
      roll += state.touchStick.x;
      pitch += -state.touchStick.y;
    }
    state.pitch = clampAxis(pitch);
    state.roll = clampAxis(roll);
    state.throttleDelta = throttleDelta;
    state.brake = keys.has('KeyB');
    return state;
  }

  return { read, state, keys };
}

function clampAxis(v) {
  // Small dead zone so a resting hand does not drift the plane.
  if (Math.abs(v) < 0.06) return 0;
  return Math.max(-1, Math.min(1, v));
}
