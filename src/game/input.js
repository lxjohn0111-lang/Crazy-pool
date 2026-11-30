// Input: mouse (hover-aim, drag-back power), touch (finger aim + power slider), keyboard.
import { clamp } from '../util/math.js';

export class Input {
  constructor(app) {
    this.app = app;
    this.canvas = app.renderer.renderer.domElement;
    this.match = null;
    this.active = false;
    this.mode = null; // 'power' | 'ball' | 'aim'
    this.pointer = null; // table coords
    this.pointerScreen = { x: 0, y: 0 };
    this.keys = {};
    this.lastType = 'mouse';
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => (this.keys[e.code] = false));
  }

  get m() {
    return this.match;
  }

  beginAim(match) {
    this.match = match;
    this.active = true;
    this.mode = null;
    this.app.hud.showControls(true, match.ballInHand, this.lastType);
  }
  endAim() {
    this.active = false;
    this.mode = null;
    this.app.hud.showControls(false);
    this.app.hud.setPower(0);
  }

  tablePoint(e) {
    return this.app.renderer.screenToTable(e.clientX, e.clientY);
  }

  down(e) {
    this.app.audio.unlock();
    this.lastType = e.pointerType || 'mouse';
    const m = this.match;
    const p = this.tablePoint(e);
    this.pointer = p;
    if (!m) return;
    if ((m.state === 'rolling' || m.state === 'midAim') && p) {
      m.tap(p.x, p.y);
      return;
    }
    if (!this.active || m.state !== 'aim' || !m.isHumanTurn) return;
    if (e.button === 2) {
      this.cancelPower();
      return;
    }
    const cue = m.world.cue();
    if (m.ballInHand && p && Math.hypot(p.x - cue.x, p.y - cue.y) < cue.r * 2.6) {
      this.mode = 'ball';
      this.canvas.setPointerCapture?.(e.pointerId);
      this.app.hud.hint(null);
      return;
    }
    if (e.pointerType === 'mouse') {
      this.mode = 'power';
      this.startScreen = { x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture?.(e.pointerId);
    } else {
      this.mode = 'aim';
      if (p) m.aimAtPoint(p.x, p.y);
    }
  }

  move(e) {
    this.pointerScreen = { x: e.clientX, y: e.clientY };
    const p = this.tablePoint(e);
    if (p) this.pointer = p;
    const m = this.match;
    if (!m) return;
    if (m.state === 'midAim' && p) {
      m.aimAtPoint(p.x, p.y);
      return;
    }
    if (!this.active || m.state !== 'aim' || !m.isHumanTurn) return;
    if (this.mode === 'ball' && p) {
      m.placeCue(p.x, p.y);
      return;
    }
    if (this.mode === 'power') {
      const pw = this.powerFromDrag(e.clientX, e.clientY);
      m.aim.power = pw;
      this.app.hud.setPower(pw);
      return;
    }
    if (this.mode === 'aim' && p) {
      m.aimAtPoint(p.x, p.y);
      return;
    }
    if (e.pointerType === 'mouse' && !this.mode && p && !this.app.hud.pointerOverUI(e)) m.aimAtPoint(p.x, p.y);
  }

  powerFromDrag(x, y) {
    const m = this.match;
    const r = this.app.renderer;
    const cue = m.world.cue();
    const a = r.project(cue.x, cue.y);
    const ang = m.shotAngle();
    const b = r.project(cue.x - Math.cos(ang) * 0.3, cue.y - Math.sin(ang) * 0.3);
    let bx = b.x - a.x;
    let by = b.y - a.y;
    const bl = Math.hypot(bx, by) || 1;
    bx /= bl;
    by /= bl;
    const dx = x - this.startScreen.x;
    const dy = y - this.startScreen.y;
    const along = dx * bx + dy * by;
    const scale = Math.min(r.width, r.height) * 0.36;
    return clamp(along / scale, 0, 1);
  }

  up(e) {
    const m = this.match;
    if (!m || !this.active) {
      this.mode = null;
      return;
    }
    if (this.mode === 'power') {
      if (m.aim.power > 0.02) m.requestShoot();
      else {
        m.aim.power = 0;
        this.app.hud.setPower(0);
      }
    }
    this.mode = null;
  }

  cancelPower() {
    if (!this.match) return;
    this.mode = null;
    this.match.aim.power = 0;
    this.app.hud.setPower(0);
  }

  wheel(e) {
    e.preventDefault();
    const m = this.match;
    if (!m || !this.active || m.state !== 'aim' || !m.isHumanTurn) return;
    m.aim.angle += (e.deltaY > 0 ? 1 : -1) * (e.shiftKey ? 0.0008 : 0.004);
  }

  // fine aim from HUD wheel (delta in pixels)
  fineAim(delta) {
    const m = this.match;
    if (!m || !this.active || m.state !== 'aim' || !m.isHumanTurn) return;
    m.aim.angle += delta * 0.0015;
  }

  // power slider from HUD (0..1); release => shoot
  sliderPower(p, release) {
    const m = this.match;
    if (!m || !this.active || m.state !== 'aim' || !m.isHumanTurn) return;
    m.aim.power = p;
    if (release) {
      if (p > 0.02) m.requestShoot();
      else m.aim.power = 0;
    }
  }

  keydown(e) {
    const block = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'];
    if (block.includes(e.code)) e.preventDefault();
    this.keys[e.code] = true;
    this.app.audio.unlock();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      this.app.togglePause();
      return;
    }
    const m = this.match;
    if (!m) return;
    if ((m.state === 'rolling' || m.state === 'midAim') && e.code === 'Space') {
      const p = this.pointer || { x: 0, y: 0 };
      m.tap(p.x, p.y);
      return;
    }
    if (!this.active || m.state !== 'aim' || !m.isHumanTurn) return;
    const fine = e.shiftKey ? 0.001 : 0.008;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') m.aim.angle += fine;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') m.aim.angle -= fine;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      m.aim.power = clamp(m.aim.power + 0.05, 0, 1);
      this.app.hud.setPower(m.aim.power);
    }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      m.aim.power = clamp(m.aim.power - 0.05, 0, 1);
      this.app.hud.setPower(m.aim.power);
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (m.aim.power < 0.03) {
        m.aim.power = 0.5;
        this.app.hud.setPower(0.5);
      }
      m.requestShoot();
    }
  }
}
