// Keyboard and mouse input. Arrows / WASD drive, Space brakes, Shift boosts, P pauses,
// M mutes, Enter / click confirms on menus. `drive()` reads the current driving state;
// `takeActions()` drains one-shot menu actions.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    // Enter (or a click) confirms on menus. Space is brake/reverse while racing
    // and must NOT restart from the finish screen — it used to, instantly.
    if (event.key === 'Enter') actions |= ACTION_CONFIRM;
    if (event.key.toLowerCase() === 'p' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key.toLowerCase() === 'm') actions |= ACTION_MUTE;
  }
  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }
  function onClick() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onClick);

  return {
    drive() {
      const left = keys.has('arrowleft') || keys.has('a');
      const right = keys.has('arrowright') || keys.has('d');
      const up = keys.has('arrowup') || keys.has('w');
      const down = keys.has('arrowdown') || keys.has('s');
      return {
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        throttle: up ? 1 : 0,
        brake: down || keys.has(' '),
        boost: keys.has('shift'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
