// In-match HUD: player cards, group trackers, mutator chips, power/spin controls, banners, toasts, world texts.
import { RARITY } from '../mutators/manager.js';
import { SOLIDS, STRIPES } from '../game/rules.js';
import { ballBaseColor } from '../render/textures.js';
import { clamp } from '../util/math.js';

const h = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

export function miniBall(num, size = 22) {
  const c = ballBaseColor(num);
  const stripe = num >= 9;
  const bg = stripe ? `linear-gradient(180deg,#f4efe6 0 24%,${c} 24% 76%,#f4efe6 76%)` : `radial-gradient(circle at 35% 30%, rgba(255,255,255,.55), transparent 45%), ${c}`;
  return `<span class="mini-ball" style="width:${size}px;height:${size}px;background:${bg}"><i>${num}</i></span>`;
}

export class HUD {
  constructor(app) {
    this.app = app;
    const root = h('div', 'hud hidden');
    this.root = root;
    document.getElementById('ui').appendChild(root);
    root.innerHTML = `
      <div class="topbar">
        <div class="pcard p0"><div class="avatar"></div><div class="pinfo"><div class="pname"></div><div class="pballs"></div></div><div class="turnglow"></div></div>
        <div class="center">
          <div class="round-label">ROUND <b>1</b></div>
          <div class="mut-chips"></div>
        </div>
        <div class="pcard p1"><div class="pinfo"><div class="pname"></div><div class="pballs"></div></div><div class="avatar"></div><div class="turnglow"></div><div class="speech"></div></div>
      </div>
      <button class="icon-btn pause-btn" aria-label="Pause">❚❚</button>
      <div class="toasts"></div>
      <div class="banner-wrap"></div>
      <div class="tricks"></div>
      <div class="world-texts"></div>
      <div class="hint"></div>
      <div class="controls">
        <div class="power"><div class="ptrack"><div class="pfill"></div><div class="pcue"></div></div><div class="plabel">PULL</div></div>
        <div class="spin"><div class="spinball"><div class="spindot"></div><div class="spincross"></div></div><div class="slabel">SPIN</div></div>
        <div class="fineaim"><div class="ridges"></div></div>
      </div>
      <div class="mut-detail hidden"></div>
      <div class="rewind-prompt hidden"><div class="rw-title">⏪ TIME MACHINE</div><div class="rw-sub">Not happy with that shot?</div><div class="rw-btns"><button class="btn ghost keep">KEEP IT</button><button class="btn hot rewind">REWIND!</button></div><div class="rw-timer"><i></i></div></div>
      <div class="versus hidden"></div>
    `;
    this.q = (s) => root.querySelector(s);
    this.cards = [this.q('.pcard.p0'), this.q('.pcard.p1')];
    this.q('.pause-btn').addEventListener('click', () => this.app.togglePause());
    this.setupPower();
    this.setupSpin();
    this.setupFineAim();
    this.q('.mut-chips').addEventListener('click', () => this.toggleMutDetail());
    this.q('.mut-detail').addEventListener('click', () => this.toggleMutDetail(false));
  }

  show(v = true) {
    this.root.classList.toggle('hidden', !v);
  }

  pointerOverUI(e) {
    const t = e.target;
    return t && t.closest && !!t.closest('.controls .power, .controls .spin, .controls .fineaim, .topbar, .icon-btn, .rewind-prompt, .mut-detail');
  }

  // ---------------------------------------------------------------- setup
  setupMatch(match) {
    this.match = match;
    this.show(true);
    match.players.forEach((p, i) => {
      const c = this.cards[i];
      c.querySelector('.avatar').innerHTML = `<span>${p.avatar}</span>`;
      c.querySelector('.avatar').style.setProperty('--pc', p.color);
      c.querySelector('.pname').innerHTML = `${escapeHtml(p.name)} ${p.level ? `<em>LV ${p.level}</em>` : ''}`;
      c.style.setProperty('--pc', p.color);
    });
    this.updateBalls(match);
    this.setRound(0);
    this.q('.mut-chips').innerHTML = '';
    this.q('.world-texts').innerHTML = '';
    this.q('.toasts').innerHTML = '';
    this.q('.tricks').innerHTML = '';
    this.setTurn(-1);
    this.resetSpin();
  }

  setRound(n) {
    this.q('.round-label').innerHTML = n ? `ROUND <b>${n}</b>` : 'GET READY';
  }

  setMutators(defs, newOnes) {
    const el = this.q('.mut-chips');
    el.innerHTML = defs
      .filter((d) => !d.meta)
      .map((d) => `<div class="mut-chip r-${d.rarity}" style="--rc:${RARITY[d.rarity].color}"><span class="mi">${d.icon}</span><span class="mn">${d.name}</span></div>`)
      .join('');
    this.activeDefs = defs.filter((d) => !d.meta);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    void newOnes;
  }

  toggleMutDetail(force) {
    const d = this.q('.mut-detail');
    const show = force ?? d.classList.contains('hidden');
    if (show && this.activeDefs?.length) {
      d.innerHTML = this.activeDefs
        .map((m) => `<div class="md-card" style="--rc:${RARITY[m.rarity].color}"><div class="md-icon">${m.icon}</div><div class="md-r">${RARITY[m.rarity].label}</div><div class="md-name">${m.name}</div><div class="md-desc">${m.desc}</div></div>`)
        .join('') + '<div class="md-close">tap to close</div>';
      d.classList.remove('hidden');
    } else d.classList.add('hidden');
  }

  setTurn(p, bih) {
    this.cards.forEach((c, i) => c.classList.toggle('active', i === p));
    void bih;
  }

  updateBalls(match) {
    const rules = match.rules;
    const w = match.world;
    [0, 1].forEach((i) => {
      const el = this.cards[i].querySelector('.pballs');
      const g = rules.groups[i];
      let html = '';
      if (!g) {
        html = `<span class="open-tag">OPEN TABLE</span>`;
      } else {
        const list = g === 'solids' ? SOLIDS : STRIPES;
        const onEight = rules.onEight(w, i);
        for (const n of list) {
          const on = w.balls.some((b) => b.num === n && b.onTable);
          html += `<span class="mb ${on ? '' : 'gone'}">${miniBall(n, 20)}</span>`;
        }
        const eightOn = w.balls.some((b) => b.num === 8 && b.onTable);
        html += `<span class="mb eight ${onEight ? 'hot' : ''} ${eightOn ? '' : 'gone'}">${miniBall(8, 20)}</span>`;
      }
      if (el.dataset.html !== html) {
        el.innerHTML = html;
        el.dataset.html = html;
      }
    });
  }

  // ---------------------------------------------------------------- controls
  showControls(v, ballInHand, ptype) {
    const c = this.q('.controls');
    c.classList.toggle('on', v);
    c.classList.toggle('touch', ptype === 'touch' || this.app.isTouch);
    if (v) {
      this.setPower(0);
      const t = this.app.progression.data.tutorial;
      if (!t.done) {
        if (ballInHand && t.shots > 0) this.hint('Drag the cue ball to place it • then aim & shoot');
        else if (this.app.isTouch) this.hint('Drag on the table to aim • Pull the power bar down & release to shoot');
        else this.hint('Move the mouse to aim • Click, drag back & release to shoot');
      } else if (ballInHand) this.hint(this.app.isTouch ? 'BALL IN HAND — drag the cue ball' : 'BALL IN HAND — drag the cue ball to place it', 'bih');
      else this.hint(null);
    }
  }

  setAiming(v) {
    this.root.classList.toggle('aiming', v);
    if (!v) this.hint(null);
  }

  setPower(p) {
    this.q('.pfill').style.height = `${p * 100}%`;
    this.q('.pcue').style.transform = `translateY(${p * 100}%)`;
    this.q('.power').classList.toggle('hot', p > 0.85);
  }

  setupPower() {
    const pw = this.q('.power .ptrack');
    let dragging = false;
    const calc = (e) => {
      const r = pw.getBoundingClientRect();
      return clamp((e.clientY - r.top) / r.height, 0, 1);
    };
    pw.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.app.audio.unlock();
      dragging = true;
      pw.setPointerCapture(e.pointerId);
      const p = calc(e);
      this.setPower(p);
      this.app.input.sliderPower(p, false);
    });
    pw.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const p = calc(e);
      this.setPower(p);
      this.app.input.sliderPower(p, false);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      const p = calc(e);
      this.app.input.sliderPower(p, true);
      this.setPower(0);
    };
    pw.addEventListener('pointerup', end);
    pw.addEventListener('pointercancel', () => {
      dragging = false;
      this.app.input.sliderPower(0, true);
      this.setPower(0);
    });
  }

  setupSpin() {
    const sb = this.q('.spinball');
    const dot = this.q('.spindot');
    let dragging = false;
    const set = (e) => {
      const r = sb.getBoundingClientRect();
      let x = ((e.clientX - r.left) / r.width) * 2 - 1;
      let y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      const l = Math.hypot(x, y);
      if (l > 0.8) {
        x *= 0.8 / l;
        y *= 0.8 / l;
      }
      if (Math.hypot(x, y) < 0.12) x = y = 0;
      dot.style.left = `${50 + x * 50}%`;
      dot.style.top = `${50 - y * 50}%`;
      const m = this.app.input.match;
      if (m && m.state === 'aim' && m.isHumanTurn) {
        m.aim.spinX = x / 0.8;
        m.aim.spinY = y / 0.8;
      }
    };
    sb.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      dragging = true;
      sb.setPointerCapture(e.pointerId);
      set(e);
    });
    sb.addEventListener('pointermove', (e) => dragging && set(e));
    sb.addEventListener('pointerup', () => (dragging = false));
    sb.addEventListener('dblclick', () => this.resetSpin());
    this.spinSet = set;
  }
  resetSpin() {
    const dot = this.q('.spindot');
    dot.style.left = '50%';
    dot.style.top = '50%';
    const m = this.app.input?.match;
    if (m) {
      m.aim.spinX = 0;
      m.aim.spinY = 0;
    }
  }

  setupFineAim() {
    const fa = this.q('.fineaim');
    const ridges = this.q('.fineaim .ridges');
    let last = null;
    let off = 0;
    fa.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      last = e.clientY;
      fa.setPointerCapture(e.pointerId);
    });
    fa.addEventListener('pointermove', (e) => {
      if (last == null) return;
      const d = e.clientY - last;
      last = e.clientY;
      off += d;
      ridges.style.backgroundPositionY = `${off}px`;
      this.app.input.fineAim(d);
    });
    fa.addEventListener('pointerup', () => (last = null));
  }

  // ---------------------------------------------------------------- messaging
  banner(title, sub = '', cls = '', dur = 1.9) {
    const wrap = this.q('.banner-wrap');
    const b = h('div', `banner ${cls}`, `<div class="b-title">${title}</div>${sub ? `<div class="b-sub">${sub}</div>` : ''}`);
    wrap.innerHTML = '';
    wrap.appendChild(b);
    setTimeout(() => b.classList.add('out'), dur * 1000);
    setTimeout(() => b.remove(), dur * 1000 + 500);
  }

  turnBanner(text, color, sub) {
    const wrap = this.q('.banner-wrap');
    const b = h('div', 'turn-banner', `<div class="tb-line" style="--pc:${color}"></div><div class="tb-text">${text}</div>${sub ? `<div class="tb-sub">${sub}</div>` : ''}`);
    wrap.innerHTML = '';
    wrap.appendChild(b);
    setTimeout(() => b.classList.add('out'), 950);
    setTimeout(() => b.remove(), 1500);
  }

  toast(text, cls = '') {
    const t = h('div', `toast ${cls}`, text);
    const box = this.q('.toasts');
    box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2700);
  }

  trick(text, pts) {
    const t = h('div', 'trick', `<span class="tt">${text}</span><span class="tp">${pts}</span>`);
    this.q('.tricks').appendChild(t);
    setTimeout(() => t.remove(), 1900);
  }

  worldText(x, y, text, cls = '') {
    const p = this.app.renderer.project(x, y, 0.05);
    const t = h('div', `wtext ${cls}`, text);
    t.style.left = `${p.x}px`;
    t.style.top = `${p.y}px`;
    this.q('.world-texts').appendChild(t);
    setTimeout(() => t.remove(), 1600);
  }

  hint(text, cls = '') {
    const el = this.q('.hint');
    if (!text) {
      el.classList.remove('on');
      return;
    }
    el.className = `hint on ${cls}`;
    el.textContent = text;
  }

  say(i, text) {
    if (!text) return;
    const sp = this.cards[1].querySelector('.speech');
    sp.textContent = text;
    sp.classList.remove('on');
    void sp.offsetWidth;
    sp.classList.add('on');
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => sp.classList.remove('on'), 2800);
    void i;
  }

  versus(players, cfg) {
    const v = this.q('.versus');
    const opp = cfg.opponent;
    v.innerHTML = `
      <div class="vs-side l" style="--pc:${players[0].color}"><div class="vs-av">${players[0].avatar}</div><div class="vs-name">${escapeHtml(players[0].name)}</div><div class="vs-sub">LV ${players[0].level || 1}</div></div>
      <div class="vs-mid"><div class="vs-vs">VS</div>${cfg.ladderRank ? `<div class="vs-rank">LADDER MATCH ${cfg.ladderRank}/12</div>` : ''}</div>
      <div class="vs-side r" style="--pc:${players[1].color}"><div class="vs-av">${players[1].avatar}</div><div class="vs-name">${escapeHtml(players[1].name)}</div><div class="vs-sub">${opp ? opp.title : 'Player 2'}</div></div>`;
    v.classList.remove('hidden', 'out');
    setTimeout(() => v.classList.add('out'), cfg.quickIntro ? 1100 : 1900);
    setTimeout(() => v.classList.add('hidden'), cfg.quickIntro ? 1600 : 2400);
  }

  askRewind() {
    return new Promise((res) => {
      const el = this.q('.rewind-prompt');
      el.classList.remove('hidden');
      const bar = el.querySelector('.rw-timer i');
      bar.style.transition = 'none';
      bar.style.width = '100%';
      void bar.offsetWidth;
      bar.style.transition = 'width 5s linear';
      bar.style.width = '0%';
      const done = (v) => {
        el.classList.add('hidden');
        clearTimeout(t);
        el.querySelector('.keep').onclick = null;
        el.querySelector('.rewind').onclick = null;
        res(v);
      };
      const t = setTimeout(() => done(false), 5000);
      el.querySelector('.keep').onclick = () => done(false);
      el.querySelector('.rewind').onclick = () => done(true);
    });
  }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
