// Unit tests for plan.js (the calendar plan). Loaded from core.test.js so `node --test test/` runs them.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../plan.js');
const C = require('../core.js');
const { WORKOUTS } = require('../workouts.js');
const WEEKS = P.buildWeeks(WORKOUTS);
const all = WEEKS.flatMap(w => w.days.flat());
const ymd = s => P.dateOf(s.week, s.dow).toISOString().slice(0, 10);
const on = date => all.filter(s => ymd(s) === date);
const runSteps = (s, easyMph) => P.guided(s, { easyMph }).filter(x => x.head !== 'HIP RESET');
const runMin = s => runSteps(s, 5).reduce((a, x) => a + x.dur, 0) / 60;

test('plan: 24 weeks, Monday Dec 28 2026 to race day Sunday Jun 13 2027', () => {
  assert.strictEqual(WEEKS.length, 24);
  assert.strictEqual(P.dateOf(1, 0).toISOString().slice(0, 10), '2026-12-28');
  assert.strictEqual(P.dateOf(24, 6).toISOString().slice(0, 10), '2027-06-13');
  assert.strictEqual(on('2027-06-13')[0].type, 'race');
});

test('plan: the calendar date picks the right week and day', () => {
  assert.deepStrictEqual(P.where(new Date(2026, 11, 27)), { week: 1, dow: 0, before: true, after: false, daysToStart: 1 });
  assert.deepStrictEqual(P.where(new Date(2027, 2, 14, 3, 0)), { week: 11, dow: 6, before: false, after: false });   // DST change day
  assert.strictEqual(P.where(new Date(2027, 5, 14)).after, true);
  assert.strictEqual(P.daysToRace(new Date(2027, 5, 13)), 0);
});

test('plan: the Kickoff week is Fri strength, Sat ramp test, Sun 20 min at 5.0', () => {
  assert.ok(WEEKS[0].days.slice(0, 4).every(d => !d.length));
  assert.deepStrictEqual(on('2027-01-01').map(s => s.type + s.which), ['strengthA']);
  assert.deepStrictEqual(on('2027-01-02').map(s => s.workoutId), ['ramp']);
  const [run] = on('2027-01-03');
  assert.strictEqual(runMin(run), 20);
  assert.ok(runSteps(run, 5).every(x => x.mph === 5.0));
  assert.strictEqual(runMin(on('2027-01-05').find(s => s.type === 'run')), 20);
});

test('plan: session ids are unique and every bike session points at a real workout', () => {
  assert.strictEqual(new Set(all.map(s => s.id)).size, all.length);
  for (const s of all.filter(x => x.type === 'bike')) assert.ok(WORKOUTS.find(w => w.id === s.workoutId), s.id + ' -> ' + s.workoutId);
});

test('plan: weekly layout, exactly 2 runs and 2 rides in every full week (brick runs not counted)', () => {
  for (const w of WEEKS.slice(1, 23)) {
    const day = d => w.days[d].map(s => s.type === 'strength' ? s.which : s.id.endsWith('trun') ? 'brick' : s.type).filter(t => t !== 'swim' && t !== 'brick').join();
    assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map(day), ['A', 'run', 'bike', 'B', '', 'bike,C', 'run'], 'week ' + w.n);
  }
  // race week: the second run is the race itself
  assert.strictEqual(WEEKS[23].days.flat().filter(s => s.type === 'bike').length, 2);
  assert.strictEqual(WEEKS[23].days.flat().filter(s => s.type === 'run' && !s.id.endsWith('trun')).length, 1);
});

test('plan: swimming starts April 12, Monday and Thursday, none before', () => {
  const swims = all.filter(s => s.type === 'swim');
  assert.strictEqual(ymd(swims[0]), '2027-04-12');
  assert.strictEqual(ymd(swims[1]), '2027-04-15');
  assert.strictEqual(swims.length, 18);
  assert.ok(swims.every(s => s.dow === 0 || s.dow === 3));
  assert.ok(swims.some(s => P.swimYards(s.sets) === 900 && /1\.5×/.test(s.blurb)));
});

test('plan: Tuesday runs match their stated totals and speeds', () => {
  const totals = [20, 22, 25, 20, 25, 28, 30, 22, 30, 32, 34, 25, 35, 35, 36, 25, 38, 38, 40, 25, 35, 30, 20];
  totals.forEach((t, i) => {
    const s = WEEKS[i + 1].days[1].find(x => x.type === 'run');
    assert.ok(Math.abs(runMin(s) - t) < 0.01, 'reference week ' + (i + 1) + ': ' + runMin(s));
    assert.ok(runSteps(s, 5).every(x => x.dur > 0 && x.mph >= 5), 'reference week ' + (i + 1));
  });
  const wk14 = runSteps(WEEKS[14].days[1].find(x => x.type === 'run'), 5);
  assert.deepStrictEqual([...new Set(wk14.map(x => x.mph))], [5.6, 6.6, 5.2]);
});

test('plan: long run reaches 4.7 mi on May 2 2027, and the brick runs are as written', () => {
  const long = all.filter(s => s.type === 'run' && s.dow === 6 && s.week > 1);
  const first = long.find(s => s.spec[0].mi >= 4.7);
  assert.strictEqual(ymd(first), '2027-05-02');
  assert.strictEqual(runMin(first), Math.round(4.7 / 5.8 * 60));
  const bricks = all.filter(s => s.id.endsWith('trun') && s.week < 24).map(s => [s.week - 1, runMin(s), runSteps(s, 5)[0].mph]);
  assert.deepStrictEqual(bricks, Object.entries(P.BRICK).map(([k, v]) => [Number(k), v[0], v[1]]));
});

test('plan: the easy-pace setting shifts every speed by the same amount and keeps the long-run distance', () => {
  for (const s of all.filter(x => x.type === 'run')) {
    const a = runSteps(s, 5.0), b = runSteps(s, 5.4);
    assert.ok(b.every(x => Math.abs(x.mph - a[Math.min(a.length - 1, b.indexOf(x))].mph - 0.4) < 0.51));
    assert.deepStrictEqual([...new Set(b.map(x => x.mph))], [...new Set(a.map(x => x.mph))].map(v => Math.round((v + 0.4) * 10) / 10), s.id);
    if (s.spec[0].mi) assert.ok(Math.abs(b.reduce((t, x) => t + x.dur * x.mph, 0) / 3600 - s.spec[0].mi) < 0.06, s.id);
  }
  const wed = on('2027-01-05').find(s => s.type === 'run');
  assert.ok(P.guided(wed, { easyMph: 5.5 })[0].say.includes('Treadmill at 5.5.'));
});

test('plan: strength routines, set counts and single-leg progressions from reference week 9', () => {
  const str = (week, which) => P.guided(WEEKS[week - 1].days.flat().find(s => s.type === 'strength' && s.which === which), {});
  const ids = st => P.blocks(st).filter(b => b.ex).map(b => b.fig);
  assert.deepStrictEqual(ids(str(2, 'A')), ['bridge', 'clamshell', 'bandwalk', 'goblet', 'rdl', 'lunge', 'legraise', 'calf']);
  assert.deepStrictEqual(ids(str(2, 'B')), ['deadbug', 'birddog', 'plank', 'sideplank', 'pallof', 'carry', 'march']);
  assert.deepStrictEqual(ids(str(10, 'A')), ['slbridge', 'clamshell', 'bandwalk', 'goblet', 'slrdl', 'lunge', 'legraise', 'slcalf']);
  assert.ok(ids(str(9, 'A')).includes('bridge') && ids(str(10, 'C')).includes('bridge'));
  const sets = (week, which, ex) => str(week, which).filter(x => !x.rest && x.ex === ex);
  assert.strictEqual(sets(2, 'A', 'goblet').length, 2);
  assert.strictEqual(sets(6, 'A', 'goblet').length, 3);
  assert.strictEqual(sets(9, 'A', 'goblet').length, 2);                       // light week (reference 8)
  assert.deepStrictEqual(sets(18, 'A', 'goblet').map(x => x.optional), [false, false, true]);
  assert.strictEqual(sets(23, 'A', 'goblet').length, 2);
  assert.strictEqual(sets(24, 'A', 'goblet').length, 1);
  assert.strictEqual(sets(6, 'B', 'carry').length, 4);
  const core = str(6, 'C');
  assert.strictEqual(core.filter(x => !x.rest && x.ex === 'bridge').length, 2);
  assert.ok(core.filter(x => x.head === 'HOLD').every(x => x.dur === 60));      // 30 s each side
  assert.strictEqual(str(14, 'B').find(x => x.head === 'HOLD' && x.fig === 'plank').dur, 60);
  assert.strictEqual(str(2, 'B').find(x => x.head === 'HOLD' && x.fig === 'plank').dur, 30);
});

test('plan: strength is all on the clock, with the work and rest times asked for', () => {
  const steps = P.guided(WEEKS[5].days[0][0], { weights: { goblet: { w: 30 } } });
  assert.ok(steps.every(x => x.t === 'timed' && x.dur >= 10));
  const work = ex => steps.filter(x => x.ex === ex && !x.rest);
  assert.deepStrictEqual(work('goblet').map(x => [x.setNo, x.dur]), [[1, 30], [2, 30], [3, 30]]);
  assert.strictEqual(work('clamshell')[0].dur, 90);                           // 15 each side
  assert.ok(work('clamshell')[0].marks.some(m => m.at === 45 && m.say === 'Switch sides.'));
  assert.strictEqual(work('bandwalk')[0].dur, 40);
  assert.ok(work('goblet')[0].marks.some(m => m.say === 'Halfway.'));
  const rests = ex => steps.filter(x => x.ex === ex && x.head === 'REST').map(x => x.dur);
  assert.deepStrictEqual(rests('goblet'), [30, 45, 45]);
  assert.deepStrictEqual(rests('clamshell'), [30, 20, 20]);
  assert.ok(steps.some(x => /Next: Goblet Squat, one dumbbell, 30 pounds/.test(x.say)));
  assert.notStrictEqual(steps[steps.length - 1].head, 'REST');
});

test('plan: a strength total is the sum of its steps and of its per-exercise times', () => {
  for (const s of all.filter(x => x.type === 'strength')) {
    const steps = P.guided(s, {}), sum = steps.reduce((a, x) => a + x.dur, 0);
    assert.strictEqual(P.secondsOf(steps), sum);
    assert.strictEqual(P.blocks(steps).reduce((a, b) => a + b.sec, 0), sum);
    assert.strictEqual(P.minutesOf(steps, s), Math.round(sum / 60));
  }
});

test('plan: weekly hours stay sensible and light weeks are lighter than the week before', () => {
  const mins = w => w.days.flat().reduce((a, s) => {
    if (s.type === 'bike') { const f = C.flattenWorkout(WORKOUTS.find(x => x.id === s.workoutId), 200); return a + (f.kind === 'ramp' ? 20 : f.duration / 60); }
    return a + P.minutesOf(P.guided(s, { easyMph: 5 }), s);
  }, 0);
  for (const w of WEEKS.slice(1)) {
    assert.ok(mins(w) / 60 <= 7, 'week ' + w.n + ' is ' + (mins(w) / 60).toFixed(1) + ' h');
    if (w.recovery) assert.ok(mins(w) < mins(WEEKS[w.n - 2]), 'week ' + w.n + ' should be lighter');
  }
});

test('plan: dumbbell weights move one SelectTech notch at a time and stay on the dial', () => {
  assert.strictEqual(P.nudge(20, 1), 22.5);
  assert.strictEqual(P.nudge(52.5, 1), 52.5);
  for (const k of Object.keys(P.EX)) if (P.EX[k].start) assert.ok(P.NOTCHES.includes(P.EX[k].start), k);
});

test('plan: calendar file has one all-day event per training day, from Jan 1 to race day', () => {
  const text = P.ics(WEEKS, () => 30);
  const days = WEEKS.reduce((a, w) => a + w.days.filter(d => d.length).length, 0);
  assert.strictEqual((text.match(/BEGIN:VEVENT/g) || []).length, days);
  assert.ok(text.includes('DTSTART;VALUE=DATE:20270101') && text.includes('DTSTART;VALUE=DATE:20270613'));
  assert.ok(!text.includes('DTSTART;VALUE=DATE:2026'));
  assert.ok(text.split('\r\n').every(l => l.length <= 75));
});

test('figures: every exercise, hold, warm-up move and hip stretch has a moving figure', () => {
  const FIG = require('../figures.js');
  for (const k of Object.keys(P.EX)) assert.ok(FIG.has(k), 'no figure for ' + k);
  for (const s of all.filter(x => x.type === 'strength' || x.type === 'run')) {
    for (const st of P.guided(s, {})) {
      if (st.fig) assert.ok(FIG.has(st.fig), st.fig);
      if (s.type === 'strength') assert.ok(st.fig, s.id + ': ' + st.title);
    }
  }
  const svg = FIG.svg('goblet');
  assert.ok(svg.startsWith('<svg') && svg.includes('<animate') && svg.includes('class="db"'));
  assert.ok(!FIG.svg('goblet', { pose: 1 }).includes('<animate'));
  assert.ok(!/NaN|undefined/.test(Object.keys(FIG.FIGS).map(k => FIG.svg(k)).join('')));
});
