/* Long Road Back - UI. State lives in localStorage; all rules live in core.js. */
(() => {
  'use strict';
  const C = window.Core, G = window.Guide;
  const KEY = 'lrb.v1';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  // Capacitor's bare bridge has no registerPlugin(); call native plugins by name instead.
  const plugin = name => new Proxy({}, { get: (_, m) => o => Cap.nativePromise(name, String(m), o || {}) });
  const LN = isNative ? plugin('LocalNotifications') : null;
  const WG = isNative ? plugin('LongRoadWidget') : null;
  const EXBY = Object.fromEntries(C.EX.map(e => [e.id, e]));
  const ORDER = ['run', 'push', 'squat', 'back', 'crunch', 'legr', 'plank'];

  let S, STORY = { chapters: [], days: [] };
  let ui = { tab: 'today', open: null };
  let prev = null;
  let modalQ = [];
  let gd = null, gTimer = null, wake = null, ac = null;

  /* ---------- storage ---------- */
  function load() {
    try { const r = localStorage.getItem(KEY); if (r) { S = C.migrate(JSON.parse(r)); return; } } catch (e) { /* fall through */ }
    S = C.newState(Date.now());
    save();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }
  const cc = () => C.compute(S, Date.now(), STORY);
  const todayKey = () => C.dkey(new Date());

  /* ---------- small helpers ---------- */
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = k => { const d = C.parseKey(k); return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; };
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + C.pad(s % 60); };
  const num = n => Number(n).toLocaleString('en-US');
  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }
  function beep(f, d) {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f || 880; g.gain.value = 0.15; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (d || 0.15)); } catch (e) { /* ignore */ }
  }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* ignore */ } };

  /* ---------- modal ---------- */
  function showModal(html) {
    modalQ.push(html);
    if (!$('#modal').hidden) return;
    nextModal();
  }
  function nextModal() {
    const m = $('#modal');
    if (!modalQ.length) { m.hidden = true; m.innerHTML = ''; return; }
    m.innerHTML = '<div class="sheet">' + modalQ.shift() + '</div>';
    m.hidden = false;
  }

  /* ---------- Today ---------- */
  function cpStatus(c, k, i, now) {
    const ex = C.excused(S, k, i);
    if (ex) return { cls: 'skip', label: C.isRest(S, k) ? 'Rest day' : 'Before you started' };
    if (C.cpDone(S, k, i)) return { cls: 'done', label: 'Done ✓' };
    const t = C.atTime(k, S.settings.times[i]);
    if (now > t + 45 * 60000) return { cls: 'late', label: 'Overdue' };
    if (now >= t) return { cls: 'now', label: 'Open now' };
    return { cls: 'future', label: 'At ' + S.settings.times[i] };
  }

  function taskRow(i, id, p, k) {
    const e = EXBY[id], [d, t] = p;
    const ok = d >= t;
    const pct = Math.round(100 * d / t);
    let ctrl;
    if (e.kind === 'reps') {
      ctrl = '<div class="btns">' +
        ['-1', '+1', '+5', '+10'].map(n => '<button data-a="rep" data-i="' + i + '" data-id="' + id + '" data-n="' + parseInt(n, 10) + '">' + n.replace('-', '−') + '</button>').join('') +
        '<button data-a="rep" data-i="' + i + '" data-id="' + id + '" data-n="max">All</button></div>';
    } else if (e.kind === 'hold') {
      ctrl = '<div class="btns"><button data-a="guide1" data-i="' + i + '" data-id="plank">Start timer</button>' +
        '<button data-a="plankdone" data-i="' + i + '">Done</button><button data-a="plankundo" data-i="' + i + '">Undo</button></div>';
    } else {
      ctrl = '<div class="btns"><button data-a="guide1" data-i="' + i + '" data-id="run">Start stopwatch</button>' +
        '<button data-a="rundone" data-i="' + i + '">' + (ok ? 'Undo' : 'Done') + '</button></div>';
    }
    const label = e.kind === 'hold' ? d + '/' + t + ' s' : e.kind === 'run' ? (ok ? 'done' : '0/1 km') : d + '/' + t;
    return '<div class="task' + (ok ? ' ok' : '') + '"><div class="top"><span>' + esc(e.name) + '</span><b>' + label + '</b></div>' +
      '<div class="bar' + (ok ? ' ok' : '') + '"><i style="width:' + pct + '%"></i></div>' + ctrl + '</div>';
  }

  function renderToday(c) {
    const k = c.todayKey, now = Date.now(), total = STORY.days.length || 53;
    const st = c.status[k];
    const b = c.belt;
    let h = '<section class="card hero"><div class="row"><div><div class="muted">' + fmtDate(k) + '</div><h1>Day ' + Math.max(c.dayNum, 0) + ' of ' + total + '</h1></div>' +
      '<span class="belt b-' + b.name.toLowerCase() + '">' + b.name + ' belt</span></div>' +
      '<div class="chips"><span class="chip">🔥 ' + c.streak + ' streak</span><span class="chip">🛡 ' + c.shields + ' shield' + (c.shields === 1 ? '' : 's') + '</span><span class="chip">' + num(c.totalXP) + ' XP</span></div>' +
      '<div style="margin-top:10px" class="bar"><i style="width:' + b.pct + '%"></i></div>' +
      '<div class="muted small" style="margin-top:4px">' + (b.next ? num(b.to - c.totalXP) + ' XP to ' + b.next + ' belt' : 'Black belt. You earned it.') + '</div></section>';

    if (c.dayNum < 1) {
      return h + '<div class="banner">The journey starts ' + fmtDate(S.settings.start) + '. Rest up.</div>';
    }
    if (c.boss) {
      h += '<section class="card boss"><div class="row"><div><div class="muted small">Chapter boss</div><div class="nm">' + esc(c.boss.name) + '</div></div>' +
        '<div class="right muted small">' + esc(c.boss.chapter) + '<br>' + num(c.boss.left) + ' / ' + num(c.boss.hp) + ' HP</div></div>' +
        '<div style="margin-top:8px" class="bar boss"><i style="width:' + c.boss.pct + '%"></i></div>' +
        '<div class="quote">“' + esc(c.boss.taunt) + '”</div></section>';
    } else {
      h += '<section class="card"><b>Every boss is down.</b><div class="muted">The Return is complete. Keep the streak alive.</div></section>';
    }
    if (c.dayNum > total) h += '<div class="banner">Day ' + c.dayNum + ': the 53-day road is done. Keep going.</div>';
    if (!isNative && !(window.matchMedia && matchMedia('(display-mode: standalone)').matches))
      h += '<div class="banner">Tip: install the Android app (APK) for reliable reminders and the home-screen widget. See Setup.</div>';
    if (S.settings.phases) { const ph = G.phaseInfo(C.phaseMonth(S, k)); h += '<div class="banner"><b>Month ' + ph.m + ': ' + esc(ph.name) + '.</b> ' + esc(ph.text) + '</div>'; }
    { const f = C.loadFactor(S, k);
      if (C.isMin(S, k)) h += '<div class="banner"><b>Bad day mode.</b> Today is a third of the reps, no run, no penalty. It counts.</div>';
      else if (f < 1 && !C.lightened(S, k)) h += '<div class="banner"><b>Ramp day.</b> Today is ' + Math.round(f * 100) + '% of the full routine. It counts.</div>';
      h += '<div class="small" style="margin:6px 0"><button data-a="minday">' + (C.isMin(S, k) ? 'Back to normal today' : 'Bad day? Use a third today') + '</button></div>'; }
    if (C.lightened(S, k)) h += '<div class="banner warn">Flare-up mode is on: today\'s reps and plank are halved.</div>';
    const debt = C.debtFor(S, k), dk = Object.keys(debt);
    if (dk.length) h += '<div class="banner warn">Carry-over in checkpoint 1: ' + dk.map(id => '+' + debt[id] + ' ' + EXBY[id].name.toLowerCase().split(' (')[0]).join(', ') + ' (half of yesterday\'s misses).</div>';
    if (st && st.free && !C.isRest(S, k)) h += '<div class="banner">Every checkpoint today was before you started. Day counted. Tomorrow it begins for real.</div>';

    // pick open card
    let open = ui.open;
    if (open == null) {
      open = -1;
      for (let i = 0; i < 3; i++) if (!C.excused(S, k, i) && !C.cpDone(S, k, i)) { open = i; break; }
    }
    ui.cur = open;
    for (let i = 0; i < 3; i++) {
      const s = cpStatus(c, k, i, now);
      const p = C.cpProgress(S, k, i);
      const isNext = s.cls !== 'done' && s.cls !== 'skip' && [0, 1, 2].filter(j => !C.excused(S, k, j) && !C.cpDone(S, k, j))[0] === i;
      h += '<article class="cp ' + s.cls + (isNext ? ' next' : '') + (open === i ? ' open' : '') + '">' +
        '<header data-a="toggle" data-i="' + i + '"><div><b>Checkpoint ' + (i + 1) + '</b> <span class="muted">' + S.settings.times[i] + '</span></div><span class="st">' + s.label + '</span></header>' +
        '<div class="body">' + ORDER.filter(id => p[id]).map(id => taskRow(i, id, p[id], k)).join('') +
        '<div class="actions"><button class="pri" data-a="guide" data-i="' + i + '">Guide me ▶</button><button data-a="fill" data-i="' + i + '">Mark all done</button></div></div></article>';
    }
    const dd = C.day(S, k);
    h += '<section class="card"><div class="row"><div><h3>Cool-down stretch (about 7 min)</h3><div class="muted small">Hips, back, shoulders, wrists. +' + C.XP.stretch + ' XP. Does not affect your streak.</div></div>' +
      '<div class="btns" style="margin:0">' + (dd.stretch ? '<button data-a="stretchundo">Done ✓</button>' : '<button class="pri" data-a="stretch">Start</button>') + '</div></div></section>';
    h += '<section class="card"><div class="row"><div><h3>Heat or hives flare-up?</h3><div class="muted small">Log it. Turn on flare-up mode in Setup to halve the next day.</div></div>' +
      '<button class="red" data-a="flare">Log</button></div></section>';
    return h;
  }

  /* ---------- Quest ---------- */
  function renderQuest(c) {
    let h = '<h1>The Long Road Back</h1><p class="muted">Your story unlocks one day at a time.</p>';
    if (c.boss) {
      h += '<section class="card boss"><div class="muted small">Current boss, ' + esc(c.boss.chapter) + '</div><div class="nm">' + esc(c.boss.name) + '</div>' +
        '<div style="margin:8px 0" class="bar boss"><i style="width:' + c.boss.pct + '%"></i></div><div class="muted small">' + num(c.boss.left) + ' / ' + num(c.boss.hp) + ' HP. Your XP is damage. Missed checkpoints heal him.</div></section>';
    }
    h += '<h2>Bosses</h2><div class="card">';
    c.bosses.forEach((b, i) => {
      const cur = c.boss === b;
      h += '<div class="lv"><span>' + (b.defeated ? '✅' : cur ? '⚔️' : '🔒') + ' ' + esc(b.name) + ' <span class="muted small">' + esc(b.chapter) + '</span></span>' +
        '<span class="muted small">' + (b.defeated ? 'Defeated' : cur ? 'Fighting' : 'Waiting') + '</span></div>';
    });
    h += '</div><h2>Scenes</h2><div class="card">';
    STORY.days.forEach(d => {
      const v = c.scenes[d.day] || 'future';
      const ch = STORY.chapters.find(x => x.n === d.ch);
      const hdr = (d.day === ch.first) ? '<div class="muted small" style="padding-top:10px">Chapter ' + ch.n + ': ' + esc(ch.name) + '</div>' : '';
      let t, sub;
      if (v === 'open') { t = esc(d.title); sub = 'Tap to read'; }
      else if (v === 'sealed') { t = 'Sealed'; sub = 'Missed. Finish 3 days in a row after it to unseal.'; }
      else if (v === 'locked') { t = d.day === STORY.days.length ? 'The final' : 'Today\'s scene'; sub = d.day === STORY.days.length ? 'Finish the day and defeat the last boss.' : 'Finish all checkpoints to unlock.'; }
      else { t = '???'; sub = 'Unlocks on day ' + d.day; }
      h += hdr + '<div class="scene ' + v + '"' + (v === 'open' ? ' data-a="scene" data-n="' + d.day + '"' : '') + '><div class="n">' + d.day + '</div><div class="t"><div>' + t + '</div><div class="muted small">' + sub + '</div></div></div>';
    });
    return h + '</div>';
  }

  function openScene(n) {
    const d = STORY.days[n - 1], ch = STORY.chapters.find(x => x.n === d.ch);
    showModal('<div class="muted small">Chapter ' + ch.n + ': ' + esc(ch.name) + ' · Day ' + d.day + '</div><h2>' + esc(d.title) + '</h2><p class="story">' + esc(d.text) + '</p><div class="actions"><button class="pri" data-a="close">Close</button></div>');
  }

  /* ---------- Guide ---------- */
  function renderGuide() {
    let h = '<h1>Guide</h1><p class="muted">What to do, how to do it, and how the game works.</p><h2>Exercises</h2>';
    ORDER.forEach(id => {
      const g = G.HOW[id];
      h += '<details><summary>' + esc(g.title) + '</summary><p class="cue">' + esc(g.cue) + '</p><ol>' + g.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol><ul>' + g.tips.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul></details>';
    });
    h += '<h2>Monthly phases</h2><details><summary>How training gets harder</summary><p class="muted small">Rep counts stay the same. Each 30-day block from Day 1 changes how the reps are done.</p><ul>' +
      [1, 2, 3, 4, 5].map(m => { const ph = G.phaseInfo(m); return '<li><b>Month ' + (m === 5 ? '5+' : m) + ': ' + esc(ph.name) + '.</b> ' + esc(G.PHASES[m - 1][2]) + '</li>'; }).join('') + '</ul></details>';
    h += '<h2>Cool-down stretches</h2><details><summary>The 7-minute routine</summary><ol>' +
      G.STRETCH.map(s => '<li><b>' + esc(s.name) + '</b> (' + s.secs + ' s' + (s.sides === 2 ? ' each side' : '') + '). ' + esc(s.how) + '</li>').join('') + '</ol></details>';
    h += '<h2>Heat and hives</h2><details open><summary>Stay safe</summary><ul>' + G.HEAT.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul></details>';
    h += '<h2>How the game works</h2><details><summary>XP, belts, bosses, penalties</summary><ul>' + G.RULES.map(r => '<li><b>' + esc(r[0]) + ':</b> ' + esc(r[1]) + '</li>').join('') + '</ul></details>';
    return h;
  }

  /* ---------- Stats ---------- */
  function renderStats(c) {
    const tot = { push: 0, squat: 0, back: 0, crunch: 0, legr: 0, plank: 0, run: 0 };
    let flares = [];
    Object.keys(S.days).forEach(k => {
      const d = S.days[k];
      d.cp.forEach(p => { C.REP_IDS.forEach(id => { tot[id] += p.r[id] || 0; }); tot.plank += p.plank || 0; if (p.run) tot.run++; });
      (d.flares || []).forEach(f => flares.push({ k, f }));
    });
    const lv = (v, per) => Math.floor(v / per);
    const rows = [['Strength', 'Pushups', tot.push, 'reps', 500], ['Stance', 'Squats', tot.squat, 'reps', 500], ['Defense', 'Lat rows', tot.back, 'reps', 500],
      ['Core', 'Crunches + leg raises', tot.crunch + tot.legr, 'reps', 500], ['Core', 'Plank', tot.plank, 's', 600], ['Stamina', 'Runs', tot.run, 'km', 5]];
    let h = '<h1>Stats</h1><section class="card"><div class="row"><div><div class="muted small">Total XP</div><div class="mid">' + num(c.totalXP) + '</div></div><span class="belt b-' + c.belt.name.toLowerCase() + '">' + c.belt.name + ' belt</span></div>' +
      '<div class="chips"><span class="chip">Best streak ' + c.best + '</span><span class="chip">Days done ' + c.completedDays + '</span><span class="chip">Missed checkpoints ' + c.missedCps + '</span><span class="chip">Bosses ' + c.bosses.filter(b => b.defeated).length + '/' + c.bosses.length + '</span></div></section>';
    h += '<h2>Belt ladder</h2><div class="card">' + C.BELTS.map((b, i) => '<div class="lv"><span>' + (c.totalXP >= b[1] ? '✅ ' : '') + b[0] + '</span><span class="muted">' + num(b[1]) + ' XP</span></div>').join('') + '</div>';
    h += '<h2>Stat levels</h2><div class="card">' + rows.map(r => '<div class="lv"><span>' + r[0] + ' <span class="muted small">' + r[1] + '</span></span><span>Lv ' + lv(r[2], r[4]) + ' <span class="muted small">(' + num(r[2]) + ' ' + r[3] + ')</span></span></div>').join('') + '</div>';
    const total = STORY.days.length || 53;
    h += '<h2>The 53 days</h2><div class="card"><div class="grid">';
    for (let n = 1; n <= total; n++) {
      const k = C.addDays(S.settings.start, n - 1), st = c.status[k];
      let cls = '';
      if (st) cls = st.free ? 'free' : st.complete ? 'complete' : st.over ? 'missed' : (st.done.length ? 'part' : '');
      h += '<div class="sq ' + cls + (k === c.todayKey ? ' today' : '') + '">' + n + '</div>';
    }
    h += '</div><div class="muted small" style="margin-top:8px">Green done, red missed, gold partial, blue free or rest.</div></div>';
    h += '<h2>Flare-up log</h2><div class="card">' + (flares.length ? flares.slice(-15).reverse().map(x => '<div class="lv"><span>' + fmtDate(x.k) + ' <span class="muted small">' + ['', 'mild', 'moderate', 'severe'][x.f.sev] + '</span></span><span class="muted small">' + esc(x.f.note) + '</span></div>').join('') : '<div class="muted">None logged.</div>') + '</div>';
    return h;
  }

  /* ---------- Settings ---------- */
  function renderSettings() {
    const s = S.settings;
    const set = (label, inner) => '<label class="set"><span>' + label + '</span>' + inner + '</label>';
    const t = (i) => set('Checkpoint ' + (i + 1), '<input type="time" data-set="time' + i + '" value="' + s.times[i] + '">');
    let h = '<h1>Setup</h1><h2>Schedule</h2><div class="card">' +
      set('Day 1 date', '<input type="date" data-set="start" value="' + s.start + '">') + t(0) + t(1) + t(2) + '</div>';
    h += '<h2>Guided sets</h2><div class="card"><div class="muted small">Reps per set in guide mode. 33 reps in sets of 5 is fine.</div>' +
      ['push', 'squat', 'back', 'crunch', 'legr'].map(id => set(EXBY[id].name.split(' (')[0], '<input type="number" min="1" max="50" data-set="ss_' + id + '" value="' + s.setSize[id] + '">')).join('') +
      set('Rest between sets (s)', '<input type="number" min="10" max="180" data-set="restSec" value="' + s.restSec + '">') + '</div>';
    h += '<h2>Options</h2><div class="card">' +
      set('Weekly rest day', '<span><input type="checkbox" data-set="restOn"' + (s.restDay.on ? ' checked' : '') + '> <select data-set="restWd">' + DOW.map((d, i) => '<option value="' + i + '"' + (s.restDay.wd === i ? ' selected' : '') + '>' + d + '</option>').join('') + '</select></span>') +
      set('Flare-up mode (halve reps next day)', '<input type="checkbox" data-set="lighten"' + (s.lighten ? ' checked' : '') + '>') +
      set('3-day ramp at the start (50%, 75%, 100%)', '<input type="checkbox" data-set="ramp"' + (s.ramp ? ' checked' : '') + '>') +
      set('Guide: as many reps as you can per set', '<input type="checkbox" data-set="amrap"' + (s.amrap ? ' checked' : '') + '>') +
      set('Monthly phases (explosive, then weights)', '<input type="checkbox" data-set="phases"' + (s.phases ? ' checked' : '') + '>') +
      set('Phase month (0 = automatic)', '<input type="number" min="0" max="60" data-set="phaseMonth" value="' + (s.phaseMonth || 0) + '">') +
      set('Reminders', '<input type="checkbox" data-set="notify"' + (s.notify ? ' checked' : '') + '>') +
      set('Extra nudges (+20, +45 min, 22:30)', '<input type="checkbox" data-set="nags"' + (s.nags ? ' checked' : '') + '>') + '</div>';
    h += '<h2>Android app</h2><div class="card">' + (isNative
      ? '<div class="btns"><button data-a="perm">Allow notifications</button><button data-a="testnotif">Test reminder</button></div><div class="muted small" id="permInfo" style="margin-top:8px">Tap "Allow notifications" first.</div>'
      : '<div class="muted">Reminders and the home-screen widget only work in the Android app (APK). In this browser version you can still track everything.</div>') +
      '<details style="margin-top:10px"><summary>Phone setup (Redmi / Xiaomi)</summary><ol>' +
      '<li>Install the APK. Allow "install unknown apps" for your browser when asked.</li>' +
      '<li>Open the app, tap Allow notifications, then Test reminder.</li>' +
      '<li>Settings > Apps > Manage apps > Long Road Back > Autostart: ON.</li>' +
      '<li>Same screen > Battery saver > No restrictions. Without this Xiaomi can silence reminders.</li>' +
      '<li>Open Recents, long-press the app card, tap the lock icon so it is not swept away.</li>' +
      '<li>Add the widget: long-press the home screen > Widgets > Long Road Back.</li></ol></details></div>';
    h += '<h2>Backup</h2><div class="card"><div class="btns"><button data-a="export">Copy backup</button><button data-a="import">Paste backup</button></div>' +
      '<div class="muted small" style="margin-top:8px">Your data lives only on this phone. Copy a backup now and then.</div></div>';
    h += '<h2>Danger zone</h2><div class="card"><button class="red" data-a="reset">Erase all progress</button></div>';
    h += '<p class="muted small" style="text-align:center">Long Road Back v1.0</p>';
    return h;
  }

  /* ---------- render ---------- */
  function render() {
    const c = cc();
    if (ui.day !== c.todayKey) { ui.day = c.todayKey; ui.open = null; }
    let h;
    if (ui.tab === 'quest') h = renderQuest(c);
    else if (ui.tab === 'guide') h = renderGuide();
    else if (ui.tab === 'stats') h = renderStats(c);
    else if (ui.tab === 'settings') h = renderSettings();
    else h = renderToday(c);
    const y = window.scrollY;
    $('#app').innerHTML = h;
    window.scrollTo(0, y);
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === ui.tab));
    return c;
  }

  /* ---------- change detection + celebrate ---------- */
  function changed() {
    save();
    const c = render();
    const k = c.todayKey, p = prev;
    if (p) {
      if (c.belt.idx > p.belt) showModal('<h2>Belt promotion</h2><p class="mid"><span class="belt b-' + c.belt.name.toLowerCase() + '">' + c.belt.name + ' belt</span></p><p>' + num(c.totalXP) + ' XP. Keep walking the road.</p><div class="actions"><button class="pri" data-a="close">Onward</button></div>');
      c.bosses.forEach((b, i) => { if (b.defeated && !p.bosses[i]) showModal('<h2>Boss defeated</h2><p class="mid">' + esc(b.name) + '</p><p class="quote">“' + esc(b.defeat) + '”</p><div class="actions"><button class="pri" data-a="close">Continue</button></div>'); });
      Object.keys(c.scenes).forEach(n => { if (c.scenes[n] === 'open' && p.scenes[n] !== 'open' && p.scenes[n] !== undefined) {
        const d = STORY.days[n - 1]; showModal('<h2>Scene unlocked</h2><p class="muted">Day ' + n + '</p><p class="mid">' + esc(d.title) + '</p><div class="actions"><button data-a="close">Later</button><button class="pri" data-a="scene" data-n="' + n + '">Read</button></div>'); } });
      for (let i = 0; i < 3; i++) if (!p.cp[i] && C.cpDone(S, k, i) && !C.excused(S, k, i)) toast('Checkpoint ' + (i + 1) + ' done. Boss takes the hit.');
    }
    prev = snap(c);
    syncSoon();
  }
  function snap(c) {
    const k = c.todayKey;
    return { belt: c.belt.idx, bosses: c.bosses.map(b => b.defeated), scenes: Object.assign({}, c.scenes), cp: [0, 1, 2].map(i => C.cpDone(S, k, i)) };
  }

  /* ---------- guided mode ---------- */
  function buildSteps(i) {
    const k = todayKey(), p = C.cpProgress(S, k, i), steps = [];
    ORDER.forEach(id => {
      if (!p[id]) return;
      const rem = p[id][1] - p[id][0];
      if (rem <= 0) return;
      if (id === 'run') steps.push({ t: 'run', id });
      else if (id === 'plank') steps.push({ t: 'hold', id, secs: rem });
      else if (S.settings.amrap) steps.push({ t: 'amrap', id, rem, j: 1 });
      else {
        const sz = S.settings.setSize[id] || 10, sets = [];
        let n = rem; while (n > 0) { sets.push(Math.min(sz, n)); n -= sz; }
        if (sets.length > 1 && sets[sets.length - 1] < Math.ceil(sz / 2)) { const l = sets.pop(); sets[sets.length - 1] += l; }
        sets.forEach((n2, j) => steps.push({ t: 'set', id, n: n2, j: j + 1, of: sets.length }));
      }
    });
    return steps;
  }
  function stretchSteps() {
    const out = [];
    G.STRETCH.forEach(s => {
      if (s.sides === 2) { out.push({ t: 'str', name: s.name, how: s.how, secs: s.secs, side: 'Left side' }); out.push({ t: 'str', name: s.name, how: s.how, secs: s.secs, side: 'Right side' }); }
      else out.push({ t: 'str', name: s.name, how: s.how, secs: s.secs, side: '' });
    });
    return out;
  }
  async function keepAwake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ } }
  function openGuide(kind, i, steps) {
    if (!steps.length) { toast('Nothing left here.'); return; }
    gd = { kind, i, steps, idx: 0, phase: 'ready', endAt: 0, startAt: 0, spent: 0, stay: false, last: {} };
    $('#guided').hidden = false; keepAwake();
    if (kind === 'stretch') startTimedPhase('prep', 3);
    gRender(); clearInterval(gTimer); gTimer = setInterval(gTick, 250);
  }
  function closeGuide() {
    clearInterval(gTimer); gd = null; $('#guided').hidden = true; $('#guided').innerHTML = '';
    try { wake && wake.release(); } catch (e) { /* ignore */ } wake = null;
  }
  function startTimedPhase(phase, secs) { gd.phase = phase; gd.endAt = Date.now() + secs * 1000; gd.startAt = Date.now(); }

  function gRender() {
    if (!gd) return;
    const st = gd.steps[gd.idx], el = $('#guided');
    const title = gd.kind === 'stretch' ? 'Cool-down' : 'Checkpoint ' + (gd.i + 1);
    let body = '', foot = '';
    if (gd.phase === 'rest') {
      const nx = gd.stay ? gd.steps[gd.idx] : gd.steps[gd.idx + 1];
      body = '<div class="muted">Rest</div><div class="big" id="gt">0:00</div><div class="muted">Next: ' + esc(stepName(nx)) + '</div>';
      foot = '<button data-g="plus">+15 s</button><button class="pri" data-g="skiprest">Skip rest</button>';
    } else if (st.t === 'set') {
      const g = G.HOW[st.id];
      const pc = S.settings.phases ? G.phaseCue(st.id, C.phaseMonth(S, todayKey()), st.j) : '';
      body = '<div class="muted">' + esc(g.title) + ' · set ' + st.j + ' of ' + st.of + '</div><div class="big">' + st.n + '</div><div class="mid">reps</div><div class="cue">' + esc(g.cue) + '</div>' + (pc ? '<div class="cue"><b>' + esc(pc) + '</b></div>' : '') +
        '<details class="gsteps"><summary>How to</summary><ol>' + g.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></details>';
      foot = '<button data-g="skip">Skip</button><button class="pri" data-g="setdone">Set done ✓</button>';
    } else if (st.t === 'amrap') {
      const g = G.HOW[st.id], pc = S.settings.phases ? G.phaseCue(st.id, C.phaseMonth(S, todayKey()), st.j) : '';
      body = '<div class="muted">' + esc(g.title) + ' · set ' + st.j + '</div><div class="big">' + st.rem + '</div><div class="mid">left</div><div class="cue">' + esc(g.cue) + '</div>' + (pc ? '<div class="cue"><b>' + esc(pc) + '</b></div>' : '') +
        '<div class="cue"><b>Do as many as you can with good form, then log how many.</b></div>' +
        '<label class="set"><span>Reps you did</span><input id="ar" type="number" inputmode="numeric" min="1" max="' + st.rem + '" value="' + Math.min(st.rem, gd.last[st.id] || 10) + '"></label>' +
        '<details class="gsteps"><summary>How to</summary><ol>' + g.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></details>';
      foot = '<button data-g="skip">Skip</button><button class="pri" data-g="setdone">Log set ✓</button>';
    } else if (st.t === 'hold') {
      const g = G.HOW.plank;
      if (gd.phase === 'ready') { body = '<div class="muted">Plank</div><div class="big">' + st.secs + ' s</div><div class="cue">' + esc(g.cue) + '</div><div class="muted">Tap Start, you get 3 seconds to get into position.</div>'; foot = '<button data-g="skip">Skip</button><button class="pri" data-g="start">Start</button>'; }
      else if (gd.phase === 'prep') { body = '<div class="muted">Get ready</div><div class="big" id="gt">3</div>'; foot = '<button data-g="skip">Cancel</button>'; }
      else { body = '<div class="muted">Hold</div><div class="big" id="gt">' + st.secs + '</div><div class="cue">' + esc(g.cue) + '</div>'; foot = '<button data-g="skip">Stop early</button><button class="pri" data-g="holddone">Done</button>'; }
    } else if (st.t === 'run') {
      const g = G.HOW.run;
      if (gd.phase === 'ready') { body = '<div class="muted">1 km run</div><div class="mid">Solid effort</div><div class="cue">' + esc(g.cue) + '</div><ol class="gsteps">' + g.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>'; foot = '<button data-g="skip">Skip</button><button class="pri" data-g="start">Start stopwatch</button>'; }
      else { body = '<div class="muted">Running</div><div class="big" id="gt">0:00</div><div class="cue">' + esc(g.cue) + '</div>'; foot = '<button data-g="skip">Cancel</button><button class="pri" data-g="rundone">Finished 1 km</button>'; }
    } else if (st.t === 'str') {
      if (gd.phase === 'prep') body = '<div class="muted">Next</div><div class="mid">' + esc(st.name) + (st.side ? ' · ' + st.side : '') + '</div><div class="big" id="gt">3</div><div class="muted">' + esc(st.how) + '</div>';
      else body = '<div class="muted">' + esc(st.name) + (st.side ? ' · ' + st.side : '') + '</div><div class="big" id="gt">' + st.secs + '</div><div class="muted">' + esc(st.how) + '</div>';
      foot = '<button data-g="skip">Skip</button><button class="pri" data-g="strnext">Next</button>';
    }
    el.innerHTML = '<div class="gh"><b>' + title + ' · step ' + (gd.idx + 1) + '/' + gd.steps.length + '</b><button data-g="close">Exit</button></div><div class="gb">' + body + '</div><div class="gf">' + foot + '</div>';
    gTick();
  }
  function stepName(st) {
    if (!st) return 'finish';
    if (st.t === 'set') return EXBY[st.id].name.split(' (')[0] + ' set ' + st.j + '/' + st.of + ' (' + st.n + ')';
    if (st.t === 'amrap') return EXBY[st.id].name.split(' (')[0] + ' (' + st.rem + ' left)';
    if (st.t === 'hold') return 'Plank ' + st.secs + ' s';
    if (st.t === 'run') return '1 km run';
    return st.name + (st.side ? ' ' + st.side : '');
  }
  function gTick() {
    if (!gd) return;
    const el = $('#gt'), now = Date.now(), st = gd.steps[gd.idx];
    if (gd.phase === 'rest') {
      const left = (gd.endAt - now) / 1000;
      if (el) el.textContent = mmss(left);
      if (left <= 0) { beep(988, 0.25); buzz([200, 100, 200]); if (gd.stay) gd.stay = false; else gd.idx++; gd.phase = 'ready'; if (gd.steps[gd.idx].t === 'str') startTimedPhase('prep', 3); gRender(); }
    } else if (gd.phase === 'prep') {
      const left = (gd.endAt - now) / 1000;
      if (el) el.textContent = Math.max(1, Math.ceil(left));
      if (left <= 0) { beep(988, 0.2); startTimedPhase('run', st.secs || 30); gRender(); }
    } else if (gd.phase === 'run') {
      if (st.t === 'run') { if (el) el.textContent = mmss((now - gd.startAt) / 1000); return; }
      const left = (gd.endAt - now) / 1000;
      if (el) el.textContent = Math.max(0, Math.ceil(left));
      if (left <= 0) {
        beep(660, 0.4); buzz([300, 120, 300]);
        if (st.t === 'hold') gDone(st.secs); else gAdvance(true);
      }
    }
  }
  function gDone(v) {
    const st = gd.steps[gd.idx], k = todayKey(), i = gd.i;
    if (st.t === 'amrap') {
      const el = $('#ar'), n = Math.max(1, Math.min(st.rem, Math.floor(+(el && el.value)) || 1));
      C.addReps(S, k, i, st.id, n); st.rem -= n; st.j++; gd.last[st.id] = n; save();
      if (st.rem > 0) { gd.stay = true; startTimedPhase('rest', S.settings.restSec); gd.phase = 'rest'; gRender(); return; }
      gAdvance(false); return;
    }
    if (st.t === 'set') C.addReps(S, k, i, st.id, st.n);
    else if (st.t === 'hold') { const c = C.day(S, k).cp[i]; c.plank = (c.plank || 0) + v; }
    else if (st.t === 'run') { const c = C.day(S, k).cp[i]; c.run = true; c.runSec = v; }
    save();
    gAdvance(false);
  }
  function gAdvance(auto) {
    const last = gd.idx >= gd.steps.length - 1;
    if (last) { finishGuide(); return; }
    if (gd.kind === 'stretch') { gd.idx++; startTimedPhase('prep', 3); gRender(); return; }
    startTimedPhase('rest', S.settings.restSec); gd.phase = 'rest'; gRender();
  }
  function finishGuide() {
    const kind = gd.kind;
    closeGuide();
    if (kind === 'stretch') { C.day(S, todayKey()).stretch = true; toast('Stretch complete. +' + C.XP.stretch + ' XP'); }
    changed();
  }
  function gAction(a) {
    if (!gd) return;
    const st = gd.steps[gd.idx];
    if (a === 'close') { if (confirm('Leave the guide? Finished sets are saved.')) { closeGuide(); changed(); } }
    else if (a === 'setdone') gDone();
    else if (a === 'start') { if (st.t === 'hold') { startTimedPhase('prep', 3); } else startTimedPhase('run', 0); gRender(); }
    else if (a === 'holddone') { gDone(Math.max(1, Math.min(st.secs, Math.round((Date.now() - gd.startAt) / 1000)))); }
    else if (a === 'rundone') gDone(Math.round((Date.now() - gd.startAt) / 1000));
    else if (a === 'skip') { gd.phase = 'ready'; gd.stay = false; if (gd.idx >= gd.steps.length - 1) finishGuide(); else { gd.idx++; if (gd.steps[gd.idx].t === 'str') startTimedPhase('prep', 3); gRender(); } }
    else if (a === 'strnext') { gAdvance(false); }
    else if (a === 'plus') { gd.endAt += 15000; gTick(); }
    else if (a === 'skiprest') { gd.endAt = Date.now(); gTick(); }
  }

  /* ---------- flare modal ---------- */
  function flareModal() {
    showModal('<h2>Flare-up log</h2><p class="muted">How bad is it?</p><div class="btns"><button data-a="flaresev" data-s="1">Mild itch</button><button data-a="flaresev" data-s="2">Hives</button><button class="red" data-a="flaresev" data-s="3">Severe</button></div>' +
      '<input id="flnote" placeholder="Note (optional): where, how long" style="width:100%;margin-top:10px">' +
      '<p class="small" style="margin-top:10px;color:var(--amber)">Hives with swelling of lips or throat, trouble breathing, dizziness or fainting: stop and call emergency services (911 in Mexico).</p>' +
      '<div class="actions"><button data-a="close">Cancel</button></div>');
  }

  /* ---------- actions ---------- */
  const A = {
    tab(el) { ui.tab = el.dataset.t; render(); window.scrollTo(0, 0); },
    toggle(el) { const i = +el.dataset.i; ui.open = ui.cur === i ? -1 : i; render(); },
    rep(el) {
      const k = todayKey(), i = +el.dataset.i, id = el.dataset.id;
      const cur = C.day(S, k).cp[i].r[id] || 0;
      if (el.dataset.n === 'max') C.addReps(S, k, i, id, Math.max(0, C.targets(S, k)[i][id] - cur));
      else C.addReps(S, k, i, id, Math.max(-cur, +el.dataset.n));
      changed();
    },
    plankdone(el) { const k = todayKey(), i = +el.dataset.i; C.day(S, k).cp[i].plank = C.targets(S, k)[i].plank; changed(); },
    plankundo(el) { C.day(S, todayKey()).cp[+el.dataset.i].plank = 0; changed(); },
    rundone(el) { const c = C.day(S, todayKey()).cp[+el.dataset.i]; c.run = !c.run; changed(); },
    fill(el) { C.fillCp(S, todayKey(), +el.dataset.i); changed(); },
    guide(el) { openGuide('cp', +el.dataset.i, buildSteps(+el.dataset.i)); },
    guide1(el) { const i = +el.dataset.i, id = el.dataset.id; openGuide('cp', i, buildSteps(i).filter(s => s.id === id)); },
    stretch() { openGuide('stretch', 0, stretchSteps()); },
    stretchundo() { C.day(S, todayKey()).stretch = false; changed(); },
    minday() { const k = todayKey(); C.setMin(S, k, !C.isMin(S, k)); changed(); },
    flare() { flareModal(); },
    flaresev(el) { const n = ($('#flnote') || {}).value || ''; C.addFlare(S, todayKey(), +el.dataset.s, n, Date.now()); $('#modal').hidden = true; modalQ = []; toast('Logged. Cool down and rest.'); changed(); },
    scene(el) { $('#modal').hidden = true; modalQ = []; openScene(+el.dataset.n); },
    close() { nextModal(); },
    export() { const t = JSON.stringify(S); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Backup copied. Paste it somewhere safe.'), () => showModal('<h2>Backup</h2><textarea readonly>' + esc(t) + '</textarea><div class="actions"><button class="pri" data-a="close">Close</button></div>')); },
    import() { showModal('<h2>Paste backup</h2><textarea id="impt"></textarea><div class="actions"><button data-a="close">Cancel</button><button class="pri" data-a="doimport">Restore</button></div>'); },
    doimport() { try { const o = JSON.parse($('#impt').value); if (!o || !o.settings || !o.days) throw 0; S = C.migrate(o); save(); $('#modal').hidden = true; modalQ = []; prev = null; changed(); toast('Restored.'); } catch (e) { toast('That is not a valid backup.'); } },
    reset() { if (confirm('Erase ALL progress? This cannot be undone.') && confirm('Really erase everything?')) { localStorage.removeItem(KEY); load(); prev = null; ui.tab = 'today'; changed(); } },
    async perm() { try { const p = await LN.requestPermissions(); const e = await LN.checkExactNotificationSetting(); $('#permInfo').textContent = 'Notifications: ' + p.display + '. Exact alarms: ' + e.exact_alarm + '.'; if (e.exact_alarm !== 'granted') { try { await LN.changeExactNotificationSetting(); } catch (x) { /* ignore */ } } syncSoon(); } catch (e) { toast('Could not ask: ' + e); } },
    async testnotif() { try { await LN.schedule({ notifications: [{ id: 1, title: 'Long Road Back', body: 'Test reminder. This is what a checkpoint nudge looks like.', channelId: 'lrb', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] }); toast('Close the app. A reminder arrives in 5 seconds.'); } catch (e) { toast('Failed: ' + e); } }
  };

  document.addEventListener('click', ev => {
    const g = ev.target.closest('[data-g]');
    if (g) { gAction(g.dataset.g); return; }
    const el = ev.target.closest('[data-a]');
    if (el && A[el.dataset.a]) {
      A[el.dataset.a](el);
    }
  });
  document.addEventListener('change', ev => {
    const el = ev.target.closest('[data-set]'); if (!el) return;
    const k = el.dataset.set, s = S.settings, v = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'start') { if (/^\d{4}-\d{2}-\d{2}$/.test(v)) s.start = v; }
    else if (k.startsWith('time')) { if (v) s.times[+k.slice(4)] = v; }
    else if (k.startsWith('ss_')) s.setSize[k.slice(3)] = Math.max(1, Math.min(50, +v || 1));
    else if (k === 'restSec') s.restSec = Math.max(10, Math.min(180, +v || 45));
    else if (k === 'restOn') s.restDay.on = v;
    else if (k === 'restWd') s.restDay.wd = +v;
    else if (k === 'lighten' || k === 'notify' || k === 'nags' || k === 'phases' || k === 'amrap' || k === 'ramp') s[k] = v;
    else if (k === 'phaseMonth') s.phaseMonth = Math.max(0, Math.min(60, Math.floor(+v) || 0));
    prev = null; save(); changed(); toast('Saved.');
  });

  /* ---------- native bridge ---------- */
  let syncT;
  function syncSoon() { clearTimeout(syncT); syncT = setTimeout(syncNative, 800); }
  async function syncNative() {
    if (!isNative) return;
    const c = cc();
    try { await WG.setData({ json: JSON.stringify(C.widgetData(S, Date.now(), c)) }); } catch (e) { console.warn('widget', e); }
    try {
      const pend = await LN.getPending();
      if (pend.notifications && pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
      if (S.settings.notify) {
        const plan = C.reminderPlan(S, Date.now(), 10);
        if (plan.length) await LN.schedule({ notifications: plan.map(p => ({ id: p.id, title: p.title, body: p.body, channelId: 'lrb', schedule: { at: new Date(p.at), allowWhileIdle: true } })) });
      }
    } catch (e) { console.warn('notif', e); }
  }
  async function nativeInit() {
    if (!isNative) return;
    try { await LN.createChannel({ id: 'lrb', name: 'Checkpoint reminders', description: 'Workout checkpoint reminders', importance: 5, visibility: 1, vibration: true }); } catch (e) { /* ignore */ }
    try { const p = await LN.checkPermissions(); if (p.display !== 'granted') await LN.requestPermissions(); } catch (e) { /* ignore */ }
    syncSoon();
  }

  /* ---------- boot ---------- */
  async function boot() {
    load();
    try { STORY = await (await fetch('story.json')).json(); } catch (e) { console.warn('story', e); }
    prev = snap(cc());
    ui.tab = 'today';
    render();
    nativeInit();
    setInterval(() => { if (ui.tab === 'today' && !gd && $('#modal').hidden && !document.activeElement.matches('input,textarea,select')) { render(); } }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { render(); syncSoon(); if (gd) keepAwake(); } });
    if (!isNative && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('error', e => {
    const a = document.getElementById('app');
    if (a && !a.innerHTML.trim()) a.innerHTML = '<div class="card"><h3>Something broke</h3><p class="muted small">' + esc(e.message) + '<br>' + esc((e.filename || '').split('/').pop()) + ':' + e.lineno + '</p></div>';
  });
  boot();
})();
