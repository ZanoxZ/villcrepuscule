// Clavier (codes physiques : ZQSD sur AZERTY = WASD sur QWERTY) et souris avec PointerLock.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.active = false;
    this.dragging = false;
    this.fire = false;
    this.firePressed = false;
    this.aim = false;
    this.typing = false;
    this.wheel = 0;
    this.canvas = canvas;

    addEventListener('keydown', (e) => {
      if (this.typing) return;
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { this.wheel = Math.sign(e.deltaY); }, { passive: true });
    canvas.addEventListener('mousedown', (e) => {
      this.dragging = true;
      // Le premier clic capture la souris sans tirer.
      if (!this.active || (!this.locked && this.canLock)) return;
      if (e.button === 0) { this.fire = true; this.firePressed = true; }
      if (e.button === 2) this.aim = true;
    });
    addEventListener('mouseup', (e) => {
      this.dragging = false;
      if (e.button === 0) this.fire = false;
      if (e.button === 2) this.aim = false;
    });
    document.addEventListener('pointerlockerror', () => { this.canLock = false; });
    this.canLock = !!canvas.requestPointerLock;
    addEventListener('mousemove', (e) => {
      // Sans PointerLock (certains navigateurs/iframes), on oriente la camera en glissant.
      if (document.pointerLockElement === canvas || this.dragging) {
        // Certains navigateurs envoient un saut enorme a la capture de la souris : on le borne.
        this.mouseX += Math.max(-120, Math.min(120, e.movementX));
        this.mouseY += Math.max(-120, Math.min(120, e.movementY));
      }
    });
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  release() {
    this.keys.clear();
    this.fire = false;
    this.aim = false;
  }

  lock() {
    const request = this.canvas.requestPointerLock?.();
    request?.catch?.(() => { this.canLock = false; });
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }
  axisForward() { return (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0); }
  axisLeft() { return (this.down('KeyA', 'ArrowLeft') ? 1 : 0) - (this.down('KeyD', 'ArrowRight') ? 1 : 0); }

  endFrame() {
    this.pressed.clear();
    this.firePressed = false;
    this.wheel = 0;
    this.mouseX = 0;
    this.mouseY = 0;
  }
}
