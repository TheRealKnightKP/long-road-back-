// Smoke test: load the real app in jsdom, click through it, fail on any thrown error.
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const web = path.join(__dirname, '..', 'web');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => errors.push(e.message));
vc.on('error', e => errors.push(String(e)));
const dom = new JSDOM(fs.readFileSync(path.join(web, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, ''), {
  url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc
});
const w = dom.window;
w.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(path.join(web, 'story.json'), 'utf8')) });
w.scrollTo = () => {};
const calls = [];
if (process.env.NATIVE) w.Capacitor = { isNativePlatform: () => true, nativePromise: async (p, m, o) => { calls.push(p + '.' + m); if (m === 'getPending') return { notifications: [] }; if (m === 'checkPermissions') return { display: 'granted' }; return {}; } };
w.confirm = () => true;
w.matchMedia = () => ({ matches: false });
for (const f of ['core.js', 'guide.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
{ // pretend the app was first opened at midnight so all checkpoints apply
  const C = w.Core, st = C.newState(C.atTime(C.dkey(new Date()), '00:00'));
  st.settings.start = C.dkey(new Date());
  w.localStorage.setItem('lrb.v1', JSON.stringify(st));
}
w.eval(fs.readFileSync(path.join(web, 'app.js'), 'utf8'));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
(async () => {
  await sleep(100);
  const must = (c, m) => { if (!c) { errors.push('FAIL: ' + m); } };
  must($('#app h1'), 'today renders');
  console.log('today:', $('#app h1').textContent, '|', $$('.cp').length, 'checkpoints');
  must(/Month 1: Base/.test($('#app').textContent), 'phase banner on Today');
  for (const t of ['quest', 'guide', 'stats', 'settings', 'today']) {
    click($(`#nav [data-t="${t}"]`)); await sleep(20);
    must($('#app').innerHTML.length > 200, t + ' renders');
    if (t === 'guide') must(/Monthly phases/.test($('#app').textContent) && /Weighted/.test($('#app').textContent), 'guide lists phases');
    if (t === 'settings') must(/Phase month/.test($('#app').textContent), 'settings has phase month');
    console.log('tab', t, 'ok', $('#app').innerHTML.length, 'bytes');
  }
  // rep buttons
  const k = w.Core.dkey(new Date());
  const open = $('.cp.open');
  click(open.querySelector('[data-a="rep"][data-id="push"][data-n="5"]')); await sleep(10);
  const st = JSON.parse(w.localStorage.getItem('lrb.v1'));
  must(st.days[k].cp[0].r.push === 5 || st.days[k].cp[1].r.push === 5 || st.days[k].cp[2].r.push === 5, '+5 pushups saved');
  // guided mode: first unfinished cp
  click($('.cp.open [data-a="guide"]')); await sleep(30);
  must(!$('#guided').hidden, 'guided opens');
  console.log('guided:', $('#guided .gh b').textContent);
  // press through steps
  for (let n = 0; n < 400 && !$('#guided').hidden; n++) {
    const sd = $('#guided [data-g="setdone"]'), rd = $('#guided [data-g="skiprest"]'), st2 = $('#guided [data-g="start"]'), hd = $('#guided [data-g="holddone"]'), rn = $('#guided [data-g="rundone"]');
    if (sd) click(sd); else if (rd) { click(rd); await sleep(300); } else if (rn) click(rn); else if (hd) click(hd); else if (st2) { click(st2); await sleep(10); } else if ($('#gt')) { await sleep(300); } else { console.log('stuck at:', $('#guided').textContent.slice(0,120)); break; }
    await sleep(10);
  }
  console.log('guided closed:', $('#guided').hidden);
  { const stt = JSON.parse(w.localStorage.getItem('lrb.v1')); const pp = stt.days[k].cp.map(p => p.r.push || 0); console.log('push per checkpoint:', pp.join(',')); const mx = Math.max.apply(null, pp), tg = w.Core.targets(stt, k)[pp.indexOf(mx)].push; console.log('guided target:', tg); must(mx >= tg, 'as-many-as-you-can guide logs the full target pushups'); }
  const c = w.Core.compute(JSON.parse(w.localStorage.getItem('lrb.v1')), Date.now(), JSON.parse(fs.readFileSync(path.join(web, 'story.json'), 'utf8')));
  console.log('totalXP after guided session:', c.totalXP);
  // flare modal
  click($('[data-a="flare"]')); await sleep(10);
  must(!$('#modal').hidden, 'flare modal opens');
  click($('[data-a="flaresev"][data-s="2"]')); await sleep(10);
  // stretch guide
  click($('[data-a="stretch"]')); await sleep(30);
  must(!$('#guided').hidden, 'stretch guide opens');
  w.eval("document.querySelector('#guided [data-g=close]').click()"); await sleep(10);
  click($('#nav [data-t="stats"]')); await sleep(10);
  must(/Flare-up log/.test($('#app').textContent), 'stats shows flare log');
  if (errors.length) { console.error('ERRORS:\n' + errors.join('\n')); process.exit(1); }
  if (process.env.NATIVE) { await sleep(1200); console.log('native calls:', [...new Set(calls)].join(', ')); if (!calls.includes('LongRoadWidget.setData') || !calls.includes('LocalNotifications.schedule')) { console.error('native bridge calls missing'); process.exit(1); } }
  console.log('UI smoke test passed');
  process.exit(0);
})();
