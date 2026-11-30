// Menus: hub, results (with Chaos Crate), pause, settings, codex, locker, quests/daily, ladder.
import { RARITY, RARITY_ORDER } from '../mutators/manager.js';
import { MUTATORS } from '../mutators/index.js';
import { OPPONENTS } from '../meta/opponents.js';
import { CUES, FELTS, BALL_SETS } from '../meta/cosmetics.js';
import { DAILY_REWARDS, ACHIEVEMENTS, Progression } from '../meta/progression.js';
import { escapeHtml, miniBall } from './hud.js';
import { fmt } from '../util/math.js';

const $ = (root, s) => root.querySelector(s);

export class Menus {
  constructor(app) {
    this.app = app;
    this.layer = document.createElement('div');
    this.layer.className = 'menus';
    document.getElementById('ui').appendChild(this.layer);
    this.toastBox = document.createElement('div');
    this.toastBox.className = 'meta-toasts';
    document.getElementById('ui').appendChild(this.toastBox);
    this.stack = [];
  }

  get prog() {
    return this.app.progression;
  }
  get d() {
    return this.app.progression.data;
  }

  open(html, cls = '') {
    const el = document.createElement('div');
    el.className = `screen ${cls}`;
    el.innerHTML = html;
    this.layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button,.tile,.citem,.ladder-row');
      if (b && !b.disabled) this.app.audio.click();
    });
    this.stack.push(el);
    return el;
  }
  close(el) {
    if (!el) el = this.stack.pop();
    else this.stack = this.stack.filter((x) => x !== el);
    if (!el) return;
    el.classList.remove('in');
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }
  closeAll() {
    while (this.stack.length) this.close();
  }

  metaToast(html, cls = '') {
    const t = document.createElement('div');
    t.className = `meta-toast ${cls}`;
    t.innerHTML = html;
    this.toastBox.appendChild(t);
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3700);
  }
  flushProgressToasts() {
    for (const t of this.prog.takeToasts()) {
      if (t.type === 'ach') this.metaToast(`<span class="mt-i">${t.a.icon}</span><div><b>ACHIEVEMENT UNLOCKED</b><br>${t.a.name} <em>+150 🪙</em></div>`, 'ach');
      if (t.type === 'quest') this.metaToast(`<span class="mt-i">✅</span><div><b>QUEST COMPLETE</b><br>${t.q.text} — claim in Quests!</div>`, 'quest');
    }
  }

  topBar() {
    const d = this.d;
    const need = Progression.xpForLevel(d.level);
    return `<div class="mtop">
      <div class="lvl"><div class="lvl-badge">${d.level}</div><div class="lvl-bar"><i style="width:${(d.xp / need) * 100}%"></i><span>${fmt(d.xp)} / ${fmt(need)} XP</span></div></div>
      <div class="coins">🪙 <b>${fmt(d.coins)}</b></div>
      <button class="icon-btn gear" data-a="settings">⚙</button>
    </div>`;
  }

  // ---------------------------------------------------------------- hub
  hub() {
    this.closeAll();
    const d = this.d;
    const opp = OPPONENTS[Math.min(d.ladder, OPPONENTS.length - 1)];
    const daily = this.prog.dailyStatus();
    const claim = this.prog.questsClaimable;
    const disc = this.prog.discovered;
    const el = this.open(
      `${this.topBar()}
      <div class="hub">
        <div class="logo"><span class="l1">CRAZY</span><span class="l2">POOL</span><div class="logo-sub">${MUTATORS.length} MUTATORS · ZERO CHILL</div></div>
        <div class="hub-main">
          <button class="play-btn" data-a="ladder-play">
            <div class="pb-av" style="--pc:${opp.color}">${opp.avatar}</div>
            <div class="pb-txt"><div class="pb-top">${d.ladder >= OPPONENTS.length ? 'CHAMPION DEFENSE' : `LADDER ${Math.min(d.ladder + 1, 12)}/12`}</div><div class="pb-main">PLAY</div><div class="pb-sub">vs ${opp.name}</div></div>
            <div class="pb-arrow">▶</div>
          </button>
          <div class="hub-row">
            <button class="sbtn" data-a="quick">⚡ QUICK MATCH</button>
            <button class="sbtn" data-a="local">👥 2 PLAYERS</button>
            <button class="sbtn" data-a="daily-chaos">🌀 DAILY CHAOS</button>
          </div>
        </div>
        <div class="tiles">
          <div class="tile" data-a="codex"><div class="t-i">📖</div><div class="t-n">CODEX</div><div class="t-s">${disc}/${MUTATORS.length}</div><div class="t-bar"><i style="width:${(disc / MUTATORS.length) * 100}%"></i></div></div>
          <div class="tile" data-a="locker"><div class="t-i">🎱</div><div class="t-n">LOCKER</div><div class="t-s">Cues · Felts · Balls</div></div>
          <div class="tile ${claim ? 'notify' : ''}" data-a="quests"><div class="t-i">📜</div><div class="t-n">QUESTS</div><div class="t-s">${claim ? `${claim} ready!` : 'Daily goals'}</div>${claim ? `<div class="badge">${claim}</div>` : ''}</div>
          <div class="tile ${daily.available ? 'notify gift' : ''}" data-a="daily"><div class="t-i">🎁</div><div class="t-n">DAILY</div><div class="t-s">${daily.available ? 'CLAIM NOW!' : `Streak ${d.daily.streak}`}</div>${daily.available ? '<div class="badge">!</div>' : ''}</div>
          <div class="tile" data-a="ladder"><div class="t-i">🪜</div><div class="t-n">LADDER</div><div class="t-s">Rank ${Math.min(d.ladder + 1, 12)}/12</div></div>
          <div class="tile" data-a="trophies"><div class="t-i">🏆</div><div class="t-n">TROPHIES</div><div class="t-s">${Object.keys(d.achievements).length}/${ACHIEVEMENTS.length}</div></div>
        </div>
        ${d.stats.streak >= 2 ? `<div class="streak-pill">🔥 ${d.stats.streak} WIN STREAK · +${Math.min(50, d.stats.streak * 10)}% COINS</div>` : ''}
      </div>`,
      'hub-screen'
    );
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'ladder-play') this.app.startLadder();
      if (a === 'quick') this.app.startQuick();
      if (a === 'local') this.app.startLocal();
      if (a === 'daily-chaos') this.app.startDailyChaos();
      if (a === 'codex') this.codex();
      if (a === 'locker') this.locker();
      if (a === 'quests') this.quests();
      if (a === 'daily') this.daily();
      if (a === 'ladder') this.ladder();
      if (a === 'trophies') this.trophies();
      if (a === 'settings') this.settings();
    });
    this.flushProgressToasts();
    if (daily.available && !this.dailyShownThisSession) {
      this.dailyShownThisSession = true;
      setTimeout(() => this.daily(), 500);
    }
    return el;
  }

  // ---------------------------------------------------------------- results
  results(r) {
    this.closeAll();
    const won = r.won;
    const d = this.d;
    const el = this.open(
      `<div class="results ${won ? 'win' : 'lose'}">
        <div class="res-title">${r.title}</div>
        <div class="res-sub">${r.sub || ''}</div>
        <div class="res-stats">
          <div><b>${r.stats.pots}</b><span>POTS</span></div>
          <div><b>${r.stats.tricks}</b><span>TRICK SHOTS</span></div>
          <div><b>${r.rounds}</b><span>ROUNDS</span></div>
          <div><b>${fmt(r.stats.style)}</b><span>STYLE</span></div>
        </div>
        <div class="res-rewards">
          <div class="rr xp"><div class="rr-l">XP</div><div class="rr-bar"><div class="lvl-badge sm">${r.levelBefore}</div><div class="bar"><i class="xpfill"></i></div></div><div class="rr-v">+<span class="xpnum">0</span></div></div>
          <div class="rr coinrow"><div class="rr-l">COINS</div><div class="rr-v big">🪙 +<span class="coinnum">0</span></div>${r.streakBonus ? `<div class="rr-tag">🔥 STREAK +${r.streakBonus}%</div>` : ''}</div>
        </div>
        ${r.ladderMsg ? `<div class="res-ladder">${r.ladderMsg}</div>` : ''}
        <div class="crate-zone">${r.crate ? `<div class="crate" data-a="crate"><div class="crate-box">📦</div><div class="crate-l">TAP TO OPEN CHAOS CRATE</div></div>` : ''}</div>
        <div class="res-btns">
          ${r.canDouble ? `<button class="btn ad" data-a="double">📺 DOUBLE REWARDS</button>` : ''}
          <button class="btn primary" data-a="next">${r.nextLabel} ▶</button>
          <button class="btn ghost" data-a="menu">MENU</button>
        </div>
      </div>`,
      'results-screen'
    );
    // animate rewards
    this.animateRewards(el, r);
    el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'crate') this.openCrate(el, r);
      if (a === 'double') {
        const btn = $(el, '[data-a=double]');
        btn.disabled = true;
        btn.textContent = 'LOADING AD…';
        const ok = await this.app.sdk.rewardedAd();
        if (ok) {
          this.prog.addCoins(r.coins);
          this.prog.addXP(r.xp);
          btn.textContent = '✔ DOUBLED!';
          btn.classList.add('done');
          const cn = $(el, '.coinnum');
          this.countUp(cn, r.coins, r.coins * 2, 900);
          this.app.audio.levelUp();
        } else {
          btn.textContent = 'AD UNAVAILABLE';
        }
      }
      if (a === 'next') this.app.nextMatch();
      if (a === 'menu') this.app.toHub(true);
    });
    void d;
    return el;
  }

  animateRewards(el, r) {
    const A = this.app.audio;
    const xpfill = $(el, '.xpfill');
    const xpnum = $(el, '.xpnum');
    const badge = $(el, '.lvl-badge.sm');
    const coinnum = $(el, '.coinnum');
    let lvl = r.levelBefore;
    let xp = r.xpBefore;
    let need = Progression.xpForLevel(lvl);
    xpfill.style.width = `${(xp / need) * 100}%`;
    let gained = 0;
    const total = r.xp;
    const start = performance.now() + 500;
    const tick = (now) => {
      if (!el.isConnected) return;
      const t = Math.min(1, Math.max(0, (now - start) / 1400));
      const target = Math.round(total * (1 - Math.pow(1 - t, 3)));
      while (gained < target) {
        gained++;
        xp++;
        if (xp >= need) {
          xp = 0;
          lvl++;
          need = Progression.xpForLevel(lvl);
          badge.textContent = lvl;
          badge.classList.remove('boom');
          void badge.offsetWidth;
          badge.classList.add('boom');
          A.levelUp();
          this.levelUpFlash(lvl);
        }
      }
      xpnum.textContent = gained;
      xpfill.style.width = `${(xp / need) * 100}%`;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => this.countUp(coinnum, 0, r.coins, 1200, true), 900);
  }

  countUp(el, from, to, dur, sound) {
    const t0 = performance.now();
    let last = from;
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const v = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      el.textContent = fmt(v);
      if (sound && v - last >= Math.max(1, (to - from) / 12)) {
        this.app.audio.coin(Math.floor(t * 8));
        last = v;
      }
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  levelUpFlash(lvl) {
    const unlocks = [];
    for (const [kind, cat] of [
      ['cue', CUES],
      ['felt', FELTS],
      ['balls', BALL_SETS],
    ])
      for (const [id, it] of Object.entries(cat)) if (it.level === lvl) unlocks.push(`${it.name}`);
    this.metaToast(`<span class="mt-i">⭐</span><div><b>LEVEL ${lvl}!</b><br>${unlocks.length ? `Unlocked in shop: ${unlocks.join(', ')}` : 'Keep the chaos going!'}</div>`, 'level');
    this.app.renderer.fx.flash('#ffe27a', 0.25);
  }

  openCrate(el, r) {
    const zone = $(el, '.crate-zone');
    const crate = $(zone, '.crate');
    if (!crate || crate.classList.contains('opening')) return;
    crate.classList.add('opening');
    const A = this.app.audio;
    A.rumble(0.8);
    setTimeout(() => {
      const reward = this.app.rollCrate();
      A.reveal(reward.rarity);
      this.app.renderer.fx.flash(RARITY[reward.rarity].color, 0.35);
      zone.innerHTML = `<div class="crate-reward r-${reward.rarity}" style="--rc:${RARITY[reward.rarity].color}"><div class="cr-rays"></div><div class="cr-i">${reward.icon}</div><div class="cr-r">${RARITY[reward.rarity].label}</div><div class="cr-n">${reward.text}</div></div>`;
      this.app.haptic(80);
      const coinEl = $(el, '.coinnum');
      if (reward.coins) this.countUp(coinEl, r.coins, r.coins + reward.coins, 700, true);
      r.coins += reward.coins || 0;
    }, 1100);
  }

  // ---------------------------------------------------------------- pause
  pause() {
    const el = this.open(
      `<div class="panel pause">
        <div class="p-title">PAUSED</div>
        <button class="btn primary" data-a="resume">▶ RESUME</button>
        <button class="btn" data-a="settings">⚙ SETTINGS</button>
        <button class="btn" data-a="codex">📖 CODEX</button>
        <button class="btn danger" data-a="leave">🚪 LEAVE MATCH</button>
      </div>`,
      'modal'
    );
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) {
        if (e.target === el) this.app.togglePause();
        return;
      }
      if (a === 'resume') this.app.togglePause();
      if (a === 'settings') this.settings();
      if (a === 'codex') this.codex();
      if (a === 'leave') this.confirm('Leave this match? It counts as a loss.', () => this.app.leaveMatch());
    });
    return el;
  }

  confirm(text, yes) {
    const el = this.open(`<div class="panel"><div class="p-title sm">${text}</div><div class="row"><button class="btn ghost" data-a="no">CANCEL</button><button class="btn danger" data-a="yes">LEAVE</button></div></div>`, 'modal');
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'no') this.close(el);
      if (a === 'yes') {
        this.close(el);
        yes();
      }
    });
  }

  // ---------------------------------------------------------------- settings
  settings() {
    const s = this.d.settings;
    const el = this.open(
      `<div class="panel settings">
        <div class="p-title">SETTINGS</div>
        <label class="srow">SOUND FX <input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-k="sfx"></label>
        <label class="srow">MUSIC <input type="range" min="0" max="1" step="0.05" value="${s.music}" data-k="music"></label>
        <div class="srow">GRAPHICS <div class="seg">${['auto', 'low', 'medium', 'high'].map((q) => `<button class="${s.quality === q ? 'on' : ''}" data-q="${q}">${q.toUpperCase()}</button>`).join('')}</div></div>
        <label class="srow">VIBRATION <input type="checkbox" ${s.haptics ? 'checked' : ''} data-k="haptics"></label>
        <div class="s-note">Graphics changes apply on next load.</div>
        <button class="btn primary" data-a="close">DONE</button>
      </div>`,
      'modal'
    );
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      s[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
      this.app.applySettings();
      this.prog.save();
    });
    el.addEventListener('click', (e) => {
      const q = e.target.dataset.q;
      if (q) {
        s.quality = q;
        el.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === q));
        this.prog.save(true);
      }
      if (e.target.closest('[data-a=close]') || e.target === el) this.close(el);
    });
  }

  // ---------------------------------------------------------------- codex
  codex(filter = 'all') {
    const codex = this.d.codex;
    const disc = this.prog.discovered;
    const list = [...MUTATORS].sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity));
    const el = this.open(
      `<div class="panel wide codex">
        <div class="p-head"><div class="p-title">MUTATOR CODEX</div><button class="icon-btn x" data-a="close">✕</button></div>
        <div class="codex-prog"><div class="bar"><i style="width:${(disc / MUTATORS.length) * 100}%"></i></div><span>${disc} / ${MUTATORS.length} DISCOVERED</span></div>
        <div class="seg filt">${['all', ...RARITY_ORDER].map((r) => `<button data-f="${r}" class="${filter === r ? 'on' : ''}">${r === 'all' ? 'ALL' : RARITY[r].label}</button>`).join('')}</div>
        <div class="codex-grid">${list
          .filter((m) => filter === 'all' || m.rarity === filter)
          .map((m) => {
            const seen = codex[m.id];
            const rc = RARITY[m.rarity].color;
            return seen
              ? `<div class="cx" style="--rc:${rc}"><div class="cx-i">${m.icon}</div><div class="cx-n">${m.name}</div><div class="cx-d">${m.desc}</div><div class="cx-s">${RARITY[m.rarity].label} · seen ${seen}×</div></div>`
              : `<div class="cx locked" style="--rc:${rc}"><div class="cx-i">?</div><div class="cx-n">???</div><div class="cx-d">Spin it in a match to discover.</div><div class="cx-s">${RARITY[m.rarity].label}</div></div>`;
          })
          .join('')}</div>
      </div>`,
      'modal'
    );
    el.addEventListener('click', (e) => {
      const f = e.target.dataset.f;
      if (f) {
        this.close(el);
        this.codex(f);
      }
      if (e.target.closest('[data-a=close]') || e.target === el) this.close(el);
    });
  }

  // ---------------------------------------------------------------- locker
  locker(tab = 'cue') {
    const d = this.d;
    const cat = tab === 'cue' ? CUES : tab === 'felt' ? FELTS : BALL_SETS;
    const items = Object.entries(cat)
      .map(([id, it]) => {
        const owned = d.owned[tab].includes(id);
        const eq = d.equipped[tab] === id;
        const lockedLvl = d.level < it.level;
        let preview = '';
        if (tab === 'felt') preview = `<div class="sw" style="background:${it.color}"></div>`;
        else if (tab === 'balls') preview = `<div class="sw balls">${miniBall(1, 22)}${miniBall(11, 22)}${miniBall(8, 22)}</div>`;
        else preview = `<div class="sw cue cue-${id}"></div>`;
        let action;
        if (eq) action = `<span class="eq">EQUIPPED</span>`;
        else if (owned) action = `<button class="btn sm" data-eq="${id}">EQUIP</button>`;
        else if (lockedLvl) action = `<span class="lock">🔒 LV ${it.level}</span>`;
        else action = `<button class="btn sm buy ${d.coins >= it.price ? '' : 'poor'}" data-buy="${id}">🪙 ${fmt(it.price)}</button>`;
        return `<div class="citem ${eq ? 'eq' : ''} ${lockedLvl && !owned ? 'locked' : ''}">${preview}<div class="ci-n">${it.name}</div>${it.stats ? `<div class="ci-s">${it.stats}</div>` : ''}${action}</div>`;
      })
      .join('');
    const el = this.open(
      `<div class="panel wide locker">
        <div class="p-head"><div class="p-title">LOCKER</div><div class="coins">🪙 <b>${fmt(d.coins)}</b></div><button class="icon-btn x" data-a="close">✕</button></div>
        <div class="seg tabs">${[
          ['cue', 'CUES'],
          ['felt', 'FELTS'],
          ['balls', 'BALL SETS'],
        ]
          .map(([k, n]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`)
          .join('')}</div>
        <div class="locker-grid">${items}</div>
      </div>`,
      'modal locker-modal'
    );
    el.addEventListener('click', (e) => {
      const t = e.target.dataset.t;
      const eq = e.target.dataset.eq;
      const buy = e.target.dataset.buy;
      if (t) {
        this.close(el);
        this.locker(t);
      }
      if (eq) {
        this.prog.equip(tab, eq);
        this.app.applyCosmetics();
        this.close(el);
        this.locker(tab);
      }
      if (buy) {
        if (this.prog.buy(tab, buy)) {
          this.app.audio.levelUp();
          this.app.applyCosmetics();
          this.metaToast(`<span class="mt-i">🛍️</span><div><b>UNLOCKED!</b><br>${cat[buy].name}</div>`, 'level');
          this.close(el);
          this.locker(tab);
        } else this.app.audio.foul();
      }
      if (e.target.closest('[data-a=close]') || e.target === el) {
        this.close(el);
        this.refreshHubSoon();
      }
    });
  }

  refreshHubSoon() {
    if (this.stack.some((s) => s.classList.contains('hub-screen'))) setTimeout(() => this.app.toHub(false), 320);
  }

  // ---------------------------------------------------------------- quests & daily
  quests() {
    this.prog.ensureQuests();
    const qs = this.d.quests.list;
    const el = this.open(
      `<div class="panel quests">
        <div class="p-head"><div class="p-title">DAILY QUESTS</div><button class="icon-btn x" data-a="close">✕</button></div>
        <div class="q-note">New quests every day. Complete them for coins & XP!</div>
        ${qs
          .map(
            (q, i) => `<div class="quest ${q.claimed ? 'claimed' : q.progress >= q.n ? 'ready' : ''}">
          <div class="q-t">${q.text}</div>
          <div class="bar"><i style="width:${(q.progress / q.n) * 100}%"></i><span>${q.progress}/${q.n}</span></div>
          ${q.claimed ? '<span class="eq">CLAIMED</span>' : q.progress >= q.n ? `<button class="btn sm hot" data-c="${i}">CLAIM 🪙${q.reward}</button>` : `<span class="q-r">🪙 ${q.reward}</span>`}
        </div>`
          )
          .join('')}
      </div>`,
      'modal'
    );
    el.addEventListener('click', (e) => {
      const c = e.target.dataset.c;
      if (c != null) {
        const got = this.prog.claimQuest(+c);
        if (got) {
          this.app.audio.levelUp();
          this.metaToast(`<span class="mt-i">🪙</span><div><b>+${got} COINS</b></div>`, 'level');
        }
        this.close(el);
        this.quests();
      }
      if (e.target.closest('[data-a=close]') || e.target === el) {
        this.close(el);
        this.refreshHubSoon();
      }
    });
  }

  daily() {
    const st = this.prog.dailyStatus();
    const day = st.available ? st.day : ((this.d.daily.streak - 1) % 7) + 1;
    const el = this.open(
      `<div class="panel daily">
        <div class="p-head"><div class="p-title">DAILY REWARD</div><button class="icon-btn x" data-a="close">✕</button></div>
        <div class="q-note">Come back every day — the rewards grow! Day 7 includes a Chaos Crate.</div>
        <div class="days">${DAILY_REWARDS.map((r, i) => `<div class="day ${i + 1 < day || (!st.available && i + 1 <= day) ? 'got' : ''} ${i + 1 === day && st.available ? 'today' : ''}"><div class="dn">DAY ${i + 1}</div><div class="di">${i === 6 ? '📦' : '🪙'}</div><div class="dv">${r}</div></div>`).join('')}</div>
        ${st.available ? `<div class="row"><button class="btn primary" data-a="claim">CLAIM 🪙${st.reward}</button><button class="btn ad" data-a="claim2">📺 CLAIM ×2</button></div>` : `<div class="q-note">Come back tomorrow for day ${(this.d.daily.streak % 7) + 1}!</div>`}
      </div>`,
      'modal'
    );
    el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'claim' || a === 'claim2') {
        let mult = 1;
        if (a === 'claim2') {
          const ok = await this.app.sdk.rewardedAd();
          mult = ok ? 2 : 1;
        }
        const got = this.prog.claimDaily(mult);
        if (got) {
          this.app.audio.levelUp();
          this.app.renderer.fx.flash('#ffd36b', 0.3);
          this.metaToast(`<span class="mt-i">🎁</span><div><b>+${got} COINS</b><br>Daily streak: ${this.d.daily.streak}</div>`, 'level');
        }
        this.close(el);
        this.refreshHubSoon();
      }
      if (a === 'close' || e.target === el) {
        this.close(el);
        this.refreshHubSoon();
      }
    });
  }

  ladder() {
    const d = this.d;
    const el = this.open(
      `<div class="panel ladder">
        <div class="p-head"><div class="p-title">THE CHAOS LADDER</div><button class="icon-btn x" data-a="close">✕</button></div>
        <div class="q-note">Beat each rival to climb. The Mutator King awaits at the top.</div>
        <div class="ladder-list">${OPPONENTS.map((o, i) => {
          const state = i < d.ladder ? 'beaten' : i === d.ladder ? 'current' : 'locked';
          return `<div class="ladder-row ${state}" style="--pc:${o.color}"><div class="lr-n">${i + 1}</div><div class="lr-av">${state === 'locked' ? '❔' : o.avatar}</div><div class="lr-t"><div class="lr-name">${state === 'locked' ? '???' : o.name}</div><div class="lr-sub">${state === 'locked' ? 'Locked' : o.title}</div></div><div class="lr-s">${state === 'beaten' ? '✔' : state === 'current' ? '▶' : '🔒'}</div></div>`;
        }).reverse().join('')}</div>
      </div>`,
      'modal'
    );
    el.addEventListener('click', (e) => {
      if (e.target.closest('.ladder-row.current')) {
        this.close(el);
        this.app.startLadder();
      }
      if (e.target.closest('[data-a=close]') || e.target === el) this.close(el);
    });
  }

  trophies() {
    const got = this.d.achievements;
    const el = this.open(
      `<div class="panel wide trophies">
        <div class="p-head"><div class="p-title">TROPHIES</div><button class="icon-btn x" data-a="close">✕</button></div>
        <div class="codex-grid">${ACHIEVEMENTS.map((a) => `<div class="cx ${got[a.id] ? '' : 'locked'}" style="--rc:${got[a.id] ? '#ffc400' : '#555'}"><div class="cx-i">${got[a.id] ? a.icon : '🔒'}</div><div class="cx-n">${a.name}</div><div class="cx-d">${a.desc}</div></div>`).join('')}</div>
      </div>`,
      'modal'
    );
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-a=close]') || e.target === el) this.close(el);
    });
  }

  nameLabel(n) {
    return escapeHtml(n);
  }
}
