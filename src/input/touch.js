// Phone/tablet controls: a virtual joystick on the left half of the screen
// moves; dragging anywhere on the right half looks around.

export function isTouchDevice() {
  // iPads report as a Mac, so also check for a touch screen.
  return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 1;
}

export function setupTouch(root, player, onButton = () => {}) {
  const stick = root.querySelector('#stick');
  const knob = root.querySelector('#stick-knob');
  const R = 55;
  let moveId = null;
  let lookId = null;
  let origin = null;
  let last = null;

  const setKnob = (dx, dy) => {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  root.addEventListener(
    'touchstart',
    (e) => {
      const btn = e.target.closest?.('button[data-act]');
      if (btn) {
        onButton(btn.dataset.act);
        e.preventDefault();
        return;
      }
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth / 2 && moveId === null) {
          moveId = t.identifier;
          origin = [t.clientX, t.clientY];
          stick.style.left = `${t.clientX - 70}px`;
          stick.style.top = `${t.clientY - 70}px`;
          stick.classList.add('active');
        } else if (lookId === null) {
          lookId = t.identifier;
          last = [t.clientX, t.clientY];
        }
      }
      e.preventDefault();
    },
    { passive: false },
  );

  root.addEventListener(
    'touchmove',
    (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === moveId) {
          let dx = t.clientX - origin[0];
          let dy = t.clientY - origin[1];
          const d = Math.hypot(dx, dy);
          if (d > R) {
            dx = (dx / d) * R;
            dy = (dy / d) * R;
          }
          setKnob(dx, dy);
          player.touch.x = dx / R;
          player.touch.y = dy / R;
        } else if (t.identifier === lookId) {
          player.look(t.clientX - last[0], t.clientY - last[1]);
          last = [t.clientX, t.clientY];
        }
      }
      e.preventDefault();
    },
    { passive: false },
  );

  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        moveId = null;
        player.touch.x = 0;
        player.touch.y = 0;
        setKnob(0, 0);
        stick.classList.remove('active');
      } else if (t.identifier === lookId) {
        lookId = null;
      }
    }
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
}
