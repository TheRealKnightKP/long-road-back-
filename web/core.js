/* Long Road Back - core logic (pure, no DOM). Works in browser and Node. */
(function (root) {
  'use strict';

  /* ---------- static data ---------- */
  const EX = [
    { id: 'run',    name: '1 km run',                     stat: 'Stamina',  kind: 'run' },
    { id: 'push',   name: 'Pushups',                      stat: 'Strength', kind: 'reps', base: [33, 33, 34] },
    { id: 'squat',  name: 'Squats',                       stat: 'Stance',   kind: 'reps', base: [33, 33, 34] },
    { id: 'back',   name: 'Floor lat rows (W pulldowns)', stat: 'Defense',  kind: 'reps', base: [33, 33, 34] },
    { id: 'crunch', name: 'Crunches',                     stat: 'Core',     kind: 'reps', base: [16, 16, 18] },
    { id: 'legr',   name: 'Leg raises',                   stat: 'Core',     kind: 'reps', base: [16, 16, 18] },
    { id: 'plank',  name: 'Plank',                        stat: 'Core',     kind: 'hold' }
  ];
  const REP_IDS = EX.filter(e => e.kind === 'reps').map(e => e.id);
  const BELTS = [['White', 0], ['Yellow', 3000], ['Orange', 8000], ['Green', 14000],
                 ['Blue', 20000], ['Brown', 27000], ['Red', 33000], ['Black', 38000]];
  const XP = { rep: 1, plankSec: 1, run: 100, cp: 30, day: 50, stretch: 40 };
  const BOSS_HP_PER_DAY = 750;
  const HEAL_PER_MISS = 150;
  const DEBT_RATE = 0.5, DEBT_CAP = 20;
  const DEFAULTS = {
    start: '2026-12-12',
    times: ['09:00', '13:00', '19:00'],
    setSize: { push: 5, squat: 15, back: 11, crunch: 8, legr: 8 },
    restSec: 45,
    restDay: { on: false, wd: 0 },
    lighten: false,
    notify: true,
    nags: true,
    phases: true,
    phaseMonth: 0,
    amrap: true,
    ramp: true
  };

  /* ---------- date helpers (local time) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const dkey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const utcDay = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const diffDays = (a, b) => Math.round(utcDay(b) - utcDay(a));
  const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); };
  const atTime = (k, hhmm) => { const [y, m, d] = k.split('-').map(Number); const [h, mi] = hhmm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
  const weekday = k => parseKey(k).getDay();

  /* ---------- state ---------- */
  function newState(nowMs) {
    return { v: 1, firstOpen: nowMs, settings: JSON.parse(JSON.stringify(DEFAULTS)), days: {} };
  }
  function migrate(s) {
    const d = JSON.parse(JSON.stringify(DEFAULTS));
    s.settings = Object.assign(d, s.settings || {});
    s.settings.setSize = Object.assign(d.setSize, (s.settings || {}).setSize || {});
    s.settings.restDay = Object.assign(d.restDay, (s.settings || {}).restDay || {});
    s.days = s.days || {};
    return s;
  }
  function day(s, k) {
    if (!s.days[k]) s.days[k] = { cp: [0, 1, 2].map(() => ({ r: {}, plank: 0, run: false, runSec: null })), stretch: false, flares: [] };
    return s.days[k];
  }
  const dayNum = (s, k) => diffDays(s.settings.start, k) + 1;
  // Training phase = 30-day block since Day 1 (1-based). phaseMonth > 0 overrides it. Rep counts never change.
  const phaseMonth = (s, k) => {
    const o = Math.floor(+s.settings.phaseMonth) || 0;
    if (o > 0) return Math.min(o, 60);
    return Math.max(1, Math.floor((dayNum(s, k) - 1) / 30) + 1);
  };

  /* ---------- targets ---------- */
  function flareNear(s, k) {
    const a = s.days[k], b = s.days[addDays(k, -1)];
    return !!((a && a.flares && a.flares.length) || (b && b.flares && b.flares.length));
  }
  const lightened = (s, k) => !!s.settings.lighten && flareNear(s, k);
  // Eased days: 3-day ramp at the start, a "bad day" a third, flare-up half. The smallest applies. Counts as complete.
  const RAMP = [0.5, 0.75, 1];
  const isMin = (s, k) => !!(s.days[k] && s.days[k].min);
  const rampFactor = (s, k) => {
    if (!s.settings.ramp) return 1;
    const n = dayNum(s, k);
    return n >= 1 && n <= RAMP.length ? RAMP[n - 1] : 1;
  };
  const loadFactor = (s, k) => Math.min(isMin(s, k) ? 1 / 3 : 1, rampFactor(s, k), lightened(s, k) ? 0.5 : 1);
  const isRest = (s, k) => !!s.settings.restDay.on && weekday(k) === s.settings.restDay.wd;
  const plankSecs = (s, k) => Math.min(60, 30 + 5 * Math.floor((Math.max(dayNum(s, k), 1) - 1) / 7));

  function excused(s, k, i) {
    if (isRest(s, k)) return true;
    return atTime(k, s.settings.times[i]) < s.firstOpen;
  }

  // targets before any carry-over debt
  function baseTargets(s, k) {
    const f = loadFactor(s, k);
    const pl = plankSecs(s, k);
    return [0, 1, 2].map(i => {
      const t = { plank: Math.round(pl * f) };
      for (const id of REP_IDS) t[id] = Math.round(EX.find(e => e.id === id).base[i] * f);
      if (i === 0 && !isMin(s, k)) t.run = 1;
      return t;
    });
  }
  function progressVs(s, k, i, t) {
    const d = s.days[k];
    const c = d && d.cp[i];
    const out = {};
    for (const id of REP_IDS) out[id] = [c ? Math.min(c.r[id] || 0, t[id]) : 0, t[id]];
    out.plank = [c ? Math.min(c.plank || 0, t.plank) : 0, t.plank];
    if (t.run) out.run = [c && c.run ? 1 : 0, 1];
    return out;
  }
  const doneVs = p => Object.keys(p).every(id => p[id][0] >= p[id][1]);

  // reps carried over from yesterday's misses (half of the missed reps, capped)
  function debtFor(s, k) {
    const y = addDays(k, -1);
    if (diffDays(s.settings.start, y) < 0) return {};
    const bt = baseTargets(s, y);
    const out = {};
    for (const id of REP_IDS) {
      let sum = 0;
      for (let i = 0; i < 3; i++) {
        if (!excused(s, y, i) && !doneVs(progressVs(s, y, i, bt[i]))) sum += bt[i][id];
      }
      const extra = Math.min(DEBT_CAP, Math.round(sum * DEBT_RATE));
      if (extra > 0) out[id] = extra;
    }
    return out;
  }

  function targets(s, k) {
    const t = baseTargets(s, k);
    const debt = isMin(s, k) ? {} : debtFor(s, k);
    for (const id in debt) t[0][id] += debt[id];
    return t;
  }

  function setMin(s, k, on) { day(s, k).min = !!on; }
  function cpProgress(s, k, i) { return progressVs(s, k, i, targets(s, k)[i]); }
  function cpDone(s, k, i) { return doneVs(cpProgress(s, k, i)); }

  /* ---------- day status ---------- */
  function dayStatus(s, k, todayKey) {
    const rest = isRest(s, k);
    const app = [], done = [], missed = [];
    for (let i = 0; i < 3; i++) {
      if (excused(s, k, i)) continue;
      app.push(i);
      if (cpDone(s, k, i)) done.push(i); else if (k < todayKey) missed.push(i);
    }
    const free = app.length === 0;
    const complete = free || done.length === app.length;
    return { rest, app, done, missed, free, complete, over: k < todayKey };
  }

  function dayXP(s, k) {
    const d = s.days[k];
    if (!d) return 0;
    let xp = 0, allDone = true, nApp = 0;
    for (let i = 0; i < 3; i++) {
      if (excused(s, k, i)) continue;
      nApp++;
      const p = cpProgress(s, k, i);
      for (const id of REP_IDS) xp += p[id][0] * XP.rep;
      xp += p.plank[0] * XP.plankSec;
      if (p.run && p.run[0]) xp += XP.run;
      if (cpDone(s, k, i)) xp += XP.cp; else allDone = false;
    }
    if (nApp && allDone) xp += XP.day;
    if (d.stretch) xp += XP.stretch;
    return xp;
  }

  /* ---------- the whole picture ---------- */
  function beltFor(xp) {
    let idx = 0;
    for (let i = 0; i < BELTS.length; i++) if (xp >= BELTS[i][1]) idx = i;
    const cur = BELTS[idx], next = BELTS[idx + 1] || null;
    return { idx, name: cur[0], next: next ? next[0] : null, from: cur[1], to: next ? next[1] : null,
             pct: next ? Math.min(100, Math.round((xp - cur[1]) / (next[1] - cur[1]) * 100)) : 100 };
  }

  function compute(s, nowMs, story) {
    const todayKey = dkey(new Date(nowMs));
    const startKey = s.settings.start;
    const out = { todayKey, dayNum: dayNum(s, todayKey), totalXP: 0, heals: 0, missedCps: 0,
                  streak: 0, best: 0, shields: 0, completedDays: 0, status: {}, scenes: {}, bosses: [] };
    const chapters = story ? story.chapters : [];
    // boss thresholds
    let cum = 0;
    const bosses = chapters.map(c => {
      const hp = (c.last - c.first + 1) * BOSS_HP_PER_DAY;
      cum += hp;
      return { n: c.n, name: c.boss.name, taunt: c.boss.taunt, defeat: c.boss.defeat, chapter: c.name, hp, cum, defeated: false };
    });
    let dmg = 0, floor = 0, streak = 0, best = 0, shields = 0;
    const nDays = Math.max(0, diffDays(startKey, todayKey)) + 1;
    if (diffDays(startKey, todayKey) >= 0) {
      for (let n = 0; n < nDays; n++) {
        const k = addDays(startKey, n);
        const st = dayStatus(s, k, todayKey);
        out.status[k] = st;
        const xp = dayXP(s, k);
        out.totalXP += xp;
        dmg += xp;
        for (const b of bosses) if (!b.defeated && dmg >= b.cum) { b.defeated = true; floor = Math.max(floor, b.cum); b.defeatedOn = k; }
        if (st.over) {
          const h = st.missed.length * HEAL_PER_MISS;
          out.heals += h; out.missedCps += st.missed.length;
          dmg = Math.max(floor, dmg - h);
        }
        // streak logic
        if (st.free || st.rest) { /* neutral */ }
        else if (st.complete) {
          streak++; best = Math.max(best, streak);
          if (streak % 7 === 0) shields = Math.min(2, shields + 1);
        } else if (st.over) {
          if (shields > 0) shields--; else streak = 0;
        }
        if (st.complete && !st.rest) out.completedDays++;
      }
    }
    out.streak = streak; out.best = best; out.shields = shields;
    out.damage = dmg;
    out.bosses = bosses;
    out.boss = bosses.find(b => !b.defeated) || null;
    if (out.boss) {
      const prev = bosses[bosses.indexOf(out.boss) - 1];
      const base = prev ? prev.cum : 0;
      out.boss.left = Math.max(0, out.boss.cum - dmg);
      out.boss.pct = Math.round(100 * out.boss.left / out.boss.hp);
      out.boss.base = base;
    }
    out.belt = beltFor(out.totalXP);

    // scenes: 1..53 follow program days
    const total = story ? story.days.length : 0;
    const comp = n => { const k = addDays(startKey, n - 1); const st = out.status[k]; return !!(st && st.complete); };
    for (let n = 1; n <= total; n++) {
      const k = addDays(startKey, n - 1);
      let v;
      if (k > todayKey) v = 'future';
      else if (comp(n)) v = 'open';
      else if (k === todayKey) v = 'locked';
      else {
        v = 'sealed';
        if (comp(n + 1) && comp(n + 2) && comp(n + 3)) v = 'open';
      }
      // final scene also needs the final boss down
      if (n === total && v === 'open' && out.boss) v = 'locked';
      out.scenes[n] = v;
    }
    return out;
  }

  /* ---------- mutators ---------- */
  function addReps(s, k, i, id, n) {
    const c = day(s, k).cp[i];
    c.r[id] = Math.max(0, (c.r[id] || 0) + n);
  }
  function fillCp(s, k, i) {
    const t = targets(s, k)[i], c = day(s, k).cp[i];
    for (const id of REP_IDS) c.r[id] = Math.max(c.r[id] || 0, t[id]);
    c.plank = Math.max(c.plank || 0, t.plank);
    if (t.run) c.run = true;
  }
  function addFlare(s, k, sev, note, nowMs) {
    day(s, k).flares.push({ t: nowMs, sev, note: note || '' });
  }

  /* ---------- reminders ---------- */
  const LINES = [
    ['Checkpoint {n}. Footwork first, excuses never.', 'Moreno is waiting. Checkpoint {n} is open.', 'Small promises kept become a black belt. Checkpoint {n}.'],
    ['Still on the mat? Checkpoint {n} is waiting.', 'Consistency before intensity. Start checkpoint {n}.'],
    ['Last nudge for checkpoint {n}. Do the reps, in sets, with rest.']
  ];
  function reminderPlan(s, nowMs, horizonDays) {
    const plan = [];
    const todayKey = dkey(new Date(nowMs));
    const base = utcDay('2026-01-01');
    for (let o = 0; o < (horizonDays || 10); o++) {
      const k = addDays(todayKey, o);
      if (diffDays(s.settings.start, k) < 0) continue;
      if (isRest(s, k)) continue;
      const idBase = (utcDay(k) - base) * 100;
      let anyOpen = false;
      for (let i = 0; i < 3; i++) {
        if (excused(s, k, i) || cpDone(s, k, i)) continue;
        anyOpen = true;
        const t0 = atTime(k, s.settings.times[i]);
        const offs = s.settings.nags ? [0, 20, 45] : [0];
        offs.forEach((m, j) => {
          const at = t0 + m * 60000;
          if (at <= nowMs + 5000) return;
          const arr = LINES[Math.min(j, 2)];
          plan.push({ id: idBase + i * 10 + j, at, title: j === 0 ? 'Long Road Back' : 'Long Road Back (' + (j === 1 ? 'again' : 'last call') + ')',
                      body: arr[(dayNum(s, k) + i) % arr.length].replace('{n}', i + 1) });
        });
      }
      if (anyOpen && s.settings.nags) {
        const at = atTime(k, '22:30');
        if (at > nowMs + 5000) plan.push({ id: idBase + 50, at, title: 'Long Road Back', body: 'Day closes at midnight. Unfinished checkpoints cost you.' });
      }
    }
    return plan;
  }

  /* ---------- widget payload ---------- */
  function widgetData(s, nowMs, c) {
    const k = c.todayKey;
    const st = c.status[k];
    const cps = [0, 1, 2].map(i => {
      const ex = excused(s, k, i);
      const dn = !ex && cpDone(s, k, i);
      const late = !ex && !dn && nowMs > atTime(k, s.settings.times[i]);
      return { t: s.settings.times[i], s: ex ? 'skip' : dn ? 'done' : late ? 'late' : 'todo' };
    });
    return { date: k, day: c.dayNum, streak: c.streak, shields: c.shields, belt: c.belt.name, xp: c.totalXP,
             boss: c.boss ? { name: c.boss.name, pct: c.boss.pct } : { name: 'Victory', pct: 0 },
             cps, complete: !!(st && st.complete) };
  }

  const api = { EX, REP_IDS, BELTS, XP, BOSS_HP_PER_DAY, HEAL_PER_MISS, DEFAULTS,
    pad, dkey, parseKey, diffDays, addDays, atTime, weekday, newState, migrate, day, dayNum, phaseMonth,
    targets, loadFactor, isMin, setMin, cpProgress, cpDone, dayStatus, dayXP, compute, beltFor, addReps, fillCp, addFlare,
    reminderPlan, widgetData, excused, isRest, lightened, plankSecs, debtFor, flareNear };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
