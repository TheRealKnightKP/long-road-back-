const assert = require('assert');
const C = require('../web/core.js');
const story = require('../web/story.json');

const T = (k, hhmm) => C.atTime(k, hhmm);
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok  -', name); };

function fresh(firstOpenKey = '2026-12-12', hhmm = '00:00') {
  const st = C.newState(T(firstOpenKey, hhmm));
  st.settings.ramp = false; // older tests assume full targets from day 1
  return st;
}
function doAll(s, k) { for (let i = 0; i < 3; i++) C.fillCp(s, k, i); }

t('full 53-day perfect run: XP, belt, bosses, streak, scenes', () => {
  const s = fresh();
  let k = s.settings.start;
  for (let n = 0; n < 53; n++) { doAll(s, k); C.day(s, k).stretch = true; k = C.addDays(k, 1); }
  const last = C.addDays(s.settings.start, 52);
  assert.strictEqual(last, '2027-02-02');
  const c = C.compute(s, T(last, '23:00'), story);
  console.log('     perfect XP =', c.totalXP, 'belt =', c.belt.name, 'streak =', c.streak, 'shields =', c.shields);
  assert.strictEqual(c.dayNum, 53);
  assert.strictEqual(c.streak, 53);
  assert.strictEqual(c.shields, 2);
  assert.ok(c.bosses.every(b => b.defeated), 'all bosses defeated');
  assert.strictEqual(c.belt.name, 'Black');
  assert.ok(Object.values(c.scenes).every(v => v === 'open'));
  const bd = c.bosses.map(b => b.defeatedOn + '(d' + (C.diffDays(s.settings.start, b.defeatedOn) + 1) + ')');
  console.log('     boss defeated on:', bd.join(' '));
  // black belt day
  let acc = 0, blackDay = null; k = s.settings.start;
  for (let n = 0; n < 53; n++) { acc += C.dayXP(s, k); if (!blackDay && acc >= 38000) blackDay = n + 1; k = C.addDays(k, 1); }
  console.log('     black belt reached on day', blackDay);
});

t('targets sum to 100/100/100/50/50 per day', () => {
  const s = fresh();
  const tg = C.targets(s, '2026-12-12');
  for (const id of ['push', 'squat', 'back']) assert.strictEqual(tg[0][id] + tg[1][id] + tg[2][id], 100);
  for (const id of ['crunch', 'legr']) assert.strictEqual(tg[0][id] + tg[1][id] + tg[2][id], 50);
  assert.strictEqual(tg[0].run, 1);
  assert.strictEqual(tg[0].plank, 30);
  assert.strictEqual(C.targets(s, C.addDays(s.settings.start, 7 * 6))[0].plank, 60);
  assert.strictEqual(C.targets(s, C.addDays(s.settings.start, 7 * 9))[0].plank, 60);
});

t('first-open excuses earlier checkpoints on day 1', () => {
  const s = fresh('2026-12-12', '14:00');
  const c = C.compute(s, T('2026-12-12', '15:00'), story);
  const st = c.status['2026-12-12'];
  assert.deepStrictEqual(st.app, [2]);
  assert.strictEqual(st.complete, false);
  C.fillCp(s, '2026-12-12', 2);
  assert.strictEqual(C.compute(s, T('2026-12-12', '20:00'), story).status['2026-12-12'].complete, true);
});

t('opening app after 19:00 on day 1: day is free, scene opens, no streak', () => {
  const s = fresh('2026-12-12', '20:00');
  const c = C.compute(s, T('2026-12-12', '20:30'), story);
  assert.strictEqual(c.status['2026-12-12'].free, true);
  assert.strictEqual(c.scenes[1], 'open');
  assert.strictEqual(c.streak, 0);
});

t('missed checkpoint: boss heals, debt carries over, capped', () => {
  const s = fresh('2026-12-13');
  const d1 = '2026-12-13', d2 = '2026-12-14';
  // day 1 (12th) free-ish: complete 13th except CP2 and CP3
  C.fillCp(s, d1, 0);
  const c = C.compute(s, T(d2, '08:00'), story);
  assert.deepStrictEqual(c.status[d1].missed, [1, 2]);
  assert.strictEqual(c.heals, 2 * C.HEAL_PER_MISS);
  const tg = C.targets(s, d2);
  // missed pushups 33+34 = 67 -> half 34 -> capped 20
  assert.strictEqual(tg[0].push, 33 + 20);
  // crunches 16+18 = 34 -> 17
  assert.strictEqual(tg[0].crunch, 16 + 17);
  // debt only on CP1
  assert.strictEqual(tg[1].push, 33);
});

t('debt does not compound across days', () => {
  const s = fresh();
  const tg = C.targets(s, '2026-12-16');
  assert.ok(tg[0].push <= 33 + 20);
  // performance: 53 days of nothing computes quickly
  const t0 = Date.now();
  C.compute(s, T('2027-02-02', '12:00'), story);
  assert.ok(Date.now() - t0 < 500, 'compute too slow: ' + (Date.now() - t0));
});

t('streak resets on a missed day, shield protects after 7 days', () => {
  const s = fresh();
  let k = s.settings.start;
  for (let n = 0; n < 7; n++) { doAll(s, k); k = C.addDays(k, 1); }       // 7 full days
  // day 8 missed
  k = C.addDays(k, 1);                                                    // day 9 done
  doAll(s, k);
  const c = C.compute(s, T(C.addDays(k, 1), '08:00'), story);
  assert.strictEqual(c.shields, 0);   // used
  assert.strictEqual(c.streak, 8);    // 7 + shielded miss holds, + day 9
  // without shield: miss two days
  const s2 = fresh(); k = s2.settings.start;
  for (let n = 0; n < 3; n++) { doAll(s2, k); k = C.addDays(k, 1); }
  k = C.addDays(k, 1); // miss one
  const c2 = C.compute(s2, T(k, '08:00'), story);
  assert.strictEqual(c2.streak, 0);
});

t('sealed scene unseals after 3 completed days following it', () => {
  const s = fresh();
  const d = n => C.addDays(s.settings.start, n - 1);
  doAll(s, d(1)); doAll(s, d(3)); doAll(s, d(4));
  let c = C.compute(s, T(d(4), '23:00'), story);
  assert.strictEqual(c.scenes[2], 'sealed');
  doAll(s, d(5));
  c = C.compute(s, T(d(5), '23:00'), story);
  assert.strictEqual(c.scenes[2], 'open');
});

t('flare + lighten setting halves targets', () => {
  const s = fresh();
  const k = '2026-12-12';
  assert.strictEqual(C.targets(s, k)[0].push, 33);
  C.addFlare(s, k, 2, 'test', T(k, '10:00'));
  assert.strictEqual(C.targets(s, k)[0].push, 33);          // setting off
  s.settings.lighten = true;
  assert.strictEqual(C.targets(s, k)[0].push, 17);
  assert.strictEqual(C.lightened(s, C.addDays(k, 1)), true);  // next day too
  assert.strictEqual(C.lightened(s, C.addDays(k, 2)), false);
});

t('rest day option is neutral and opens scene', () => {
  const s = fresh();
  s.settings.restDay = { on: true, wd: C.weekday('2026-12-13') };
  const c = C.compute(s, T('2026-12-14', '08:00'), story);
  assert.strictEqual(c.status['2026-12-13'].rest, true);
  assert.strictEqual(c.scenes[2], 'open');
});

t('reminder plan: cancels done checkpoints, ids unique, within alarm limit', () => {
  const s = fresh();
  const now = T('2026-12-13', '08:00');
  const p = C.reminderPlan(s, now, 10);
  const ids = new Set(p.map(x => x.id));
  assert.strictEqual(ids.size, p.length);
  assert.ok(p.length < 150, 'plan size ' + p.length);
  assert.ok(p.every(x => x.at > now));
  C.fillCp(s, '2026-12-13', 0);
  const p2 = C.reminderPlan(s, now, 10);
  assert.strictEqual(p.length - p2.length, 3);
  assert.ok(p.every(x => x.id < 2147483647));
});

t('widget payload shape', () => {
  const s = fresh();
  const now = T('2026-12-13', '13:30');
  const c = C.compute(s, now, story);
  const w = C.widgetData(s, now, c);
  assert.strictEqual(w.date, '2026-12-13');
  assert.deepStrictEqual(w.cps.map(x => x.s), ['late', 'late', 'todo']);
});

t('belt thresholds', () => {
  assert.strictEqual(C.beltFor(0).name, 'White');
  assert.strictEqual(C.beltFor(3000).name, 'Yellow');
  assert.strictEqual(C.beltFor(38000).name, 'Black');
});

t('monthly phases: 30-day blocks, override, counts unchanged', () => {
  const s = fresh();
  const d = n => C.addDays(s.settings.start, n - 1);
  assert.strictEqual(C.phaseMonth(s, d(1)), 1);
  assert.strictEqual(C.phaseMonth(s, d(30)), 1);
  assert.strictEqual(C.phaseMonth(s, d(31)), 2);
  assert.strictEqual(C.phaseMonth(s, d(61)), 3);
  assert.strictEqual(C.phaseMonth(s, d(-5)), 1);
  s.settings.phaseMonth = 4;
  assert.strictEqual(C.phaseMonth(s, d(1)), 4);
  const G = require('../web/guide.js').Guide;
  assert.strictEqual(G.loadKg(3), 0);
  assert.strictEqual(G.loadKg(4), 5);
  assert.strictEqual(G.loadKg(6), 9);
  assert.ok(/first 5/.test(G.phaseCue('push', 2, 1)));
  assert.strictEqual(G.phaseCue('push', 2, 2), '');
  assert.strictEqual(G.phaseCue('back', 4, 1), '');
  assert.ok(/9 kg/.test(G.phaseCue('squat', 6, 1)));
  const a = JSON.stringify(C.targets(s, d(1)));
  s.settings.phaseMonth = 0; s.settings.phases = false;
  assert.strictEqual(JSON.stringify(C.targets(s, d(1))), a, 'phase must not change rep targets');
});

t('ramp 50/75/100, bad day = a third with no run and no carry', () => {
  const s = fresh();
  const d = n => C.addDays(s.settings.start, n - 1);
  s.settings.ramp = true;
  assert.strictEqual(C.targets(s, d(1))[1].push, 17);   // round(33 * 0.5) = round(16.5) = 17
  assert.strictEqual(C.loadFactor(s, d(2)), 0.75);
  assert.strictEqual(C.loadFactor(s, d(3)), 1);
  assert.strictEqual(C.loadFactor(s, d(4)), 1);
  s.settings.ramp = false;
  assert.strictEqual(C.loadFactor(s, d(1)), 1);
  C.setMin(s, d(10), true);
  assert.ok(Math.abs(C.loadFactor(s, d(10)) - 1 / 3) < 1e-9);
  assert.strictEqual(C.targets(s, d(10))[0].run, undefined);
  assert.strictEqual(C.targets(s, d(10))[0].push, 11);
  C.setMin(s, d(10), false);
  assert.strictEqual(C.targets(s, d(10))[0].run, 1);
});

console.log('\n' + pass + ' tests passed');
