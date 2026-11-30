// Slot-machine style mutator reveal with rarity escalation, near-misses and discovery badges.
import { RARITY, RARITY_ORDER } from '../mutators/manager.js';
import { MUTATORS } from '../mutators/index.js';

export class Spinner {
  constructor(app) {
    this.app = app;
    this.el = document.createElement('div');
    this.el.className = 'spinner hidden';
    document.getElementById('ui').appendChild(this.el);
    this.el.addEventListener('pointerdown', () => (this.skip = true));
  }

  cardHTML(d, isNew) {
    const r = RARITY[d.rarity];
    return `<div class="rcard r-${d.rarity}" style="--rc:${r.color}">${isNew ? '<div class="rc-new">NEW!</div>' : ''}<div class="rc-icon">${d.icon}</div><div class="rc-name">${d.name}</div><div class="rc-rar">${r.label}</div></div>`;
  }

  async spin(picks, opts = {}) {
    const app = this.app;
    const audio = app.audio;
    const codex = app.progression.data.codex;
    const el = this.el;
    this.skip = false;
    const chaos = picks.length > 1;
    const visible = picks.filter(Boolean);
    el.className = `spinner ${chaos ? 'chaos' : ''}`;
    el.innerHTML = `
      <div class="sp-bg"></div>
      <div class="sp-head"><div class="sp-round">ROUND ${opts.round}</div><div class="sp-title">${chaos ? (picks.some((p) => p.meta) ? '☢ TRIPLE CHAOS ☢' : '⚡ CHAOS ROUND ⚡') : 'MUTATOR SPIN'}</div></div>
      <div class="sp-reels"></div>
      <div class="sp-desc"></div>
      <div class="sp-skip">tap to skip</div>`;
    const reelsEl = el.querySelector('.sp-reels');
    const pool = MUTATORS.filter((m) => !m.disabled);
    const reels = [];
    const cardW = Math.max(70, Math.min(150, Math.max(96, window.innerWidth * 0.26), (window.innerHeight * 0.5) / (visible.length * 1.3)));
    const gap = 12;
    for (let i = 0; i < visible.length; i++) {
      const target = visible[i];
      const N = 34 + i * 6;
      const targetIdx = N - 4;
      const cards = [];
      for (let k = 0; k < N; k++) {
        if (k === targetIdx) cards.push(target);
        else cards.push(pool[Math.floor(Math.random() * pool.length)]);
      }
      // near miss: a juicy legendary right after the target when the target is modest
      const nearMiss = RARITY_ORDER.indexOf(target.rarity) <= 1 && Math.random() < 0.55;
      if (nearMiss) {
        const juicy = pool.filter((m) => m.rarity === 'legendary' || m.rarity === 'mythic');
        cards[targetIdx + 1] = juicy[Math.floor(Math.random() * juicy.length)];
      }
      // sprinkle a few high rarity cards to make the reel exciting
      for (let k = 6; k < targetIdx - 2; k += 5) {
        const juicy = pool.filter((m) => m.rarity === 'epic' || m.rarity === 'legendary');
        if (Math.random() < 0.5) cards[k] = juicy[Math.floor(Math.random() * juicy.length)];
      }
      const reel = document.createElement('div');
      reel.className = 'reel';
      reel.style.setProperty('--cw', `${cardW}px`);
      reel.innerHTML = `<div class="strip">${cards.map((c, k) => this.cardHTML(c, k === targetIdx && !codex[c.id])).join('')}</div><div class="marker"></div>`;
      reelsEl.appendChild(reel);
      reels.push({ reel, strip: reel.querySelector('.strip'), targetIdx, nearMiss, target });
    }
    el.classList.remove('hidden');
    audio.whoosh(true);
    await new Promise((r) => requestAnimationFrame(r));
    el.classList.add('in');

    const spinReel = (rd, delay, dur) =>
      new Promise((resolve) => {
        const W = rd.reel.clientWidth;
        const step = cardW + gap;
        const endX = -(rd.targetIdx * step) + W / 2 - cardW / 2;
        const overshoot = rd.nearMiss ? step * 0.42 : step * 0.08;
        const t0 = performance.now() + delay;
        let lastIdx = -1;
        const tick = (now) => {
          let t = (now - t0) / dur;
          if (this.skip && t > 0 && t < 0.85) t = 0.85 + (t - 0.85) * 0.2;
          if (t < 0) {
            requestAnimationFrame(tick);
            return;
          }
          let x;
          if (t < 0.86) {
            const k = t / 0.86;
            const e = 1 - Math.pow(1 - k, 3.2);
            x = endX * e - overshoot * Math.sin(k * Math.PI * 0.5) * Math.pow(k, 6);
          } else {
            const k = Math.min(1, (t - 0.86) / 0.14);
            const from = endX - overshoot;
            x = from + (endX - from) * (1 - Math.pow(1 - k, 3));
          }
          rd.strip.style.transform = `translateX(${x}px)`;
          const idx = Math.floor((-x + W / 2) / step);
          if (idx !== lastIdx) {
            lastIdx = idx;
            audio.tick(idx);
          }
          if (t >= 1) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

    const base = this.app.progression.data.tutorial.done ? 2300 : 2700;
    await Promise.all(reels.map((rd, i) => spinReel(rd, i * 420, base + i * 500)));
    // landing
    let best = 0;
    reels.forEach((rd) => {
      const card = rd.strip.children[rd.targetIdx];
      card.classList.add('win');
      best = Math.max(best, RARITY_ORDER.indexOf(rd.target.rarity));
    });
    const bestR = RARITY_ORDER[best];
    el.classList.add(`land-${bestR}`);
    audio.reveal(bestR);
    audio.slotStop();
    const fx = this.app.renderer.fx;
    if (best >= 2) fx.shake(0.01 * best);
    if (best >= 3) {
      fx.flash(RARITY[bestR].color, 0.3);
      this.app.haptic(60);
    }
    el.querySelector('.sp-desc').innerHTML = visible
      .map((d) => `<div class="spd" style="--rc:${RARITY[d.rarity].color}"><span class="spd-i">${d.icon}</span><div><div class="spd-n">${d.name} <em>${RARITY[d.rarity].label}</em></div><div class="spd-d">${d.desc}</div></div></div>`)
      .join('');
    el.classList.add('described');
    this.skip = false;
    const hold = this.app.progression.data.tutorial.done ? 1700 : 2400;
    const t1 = performance.now();
    await new Promise((res) => {
      const chk = () => {
        if (this.skip && performance.now() - t1 > 350) return res();
        if (performance.now() - t1 > hold + visible.length * 500) return res();
        requestAnimationFrame(chk);
      };
      chk();
    });
    el.classList.add('out');
    audio.whoosh(false);
    await new Promise((r) => setTimeout(r, 380));
    el.className = 'spinner hidden';
    el.innerHTML = '';
  }
}
