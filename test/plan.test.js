// Unit tests for plan.js (the 24-week calendar plan). Loaded from core.test.js so `node --test test/` runs them.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../plan.js');
const C = require('../core.js');
const { WORKOUTS } = require('../workouts.js');
const WEEKS = P.buildWeeks(WORKOUTS);
const all = WEEKS.flatMap(w => w.days.flat());

test('plan: 24 weeks, Monday Dec 28 2026 to race day Sunday Jun 13 2027', () => {
  assert.strictEqual(WEEKS.length, 24);
  assert.strictEqual(P.dateOf(1, 0).toISOString().slice(0, 10), '2026-12-28');
  assert.strictEqual(P.dateOf(1, 0).getUTCDay(), 1);
  assert.strictEqual(P.dateOf(24, 6).toISOString().slice(0, 10), '2027-06-13');
  assert.strictEqual(WEEKS[23].days[6][0].type, 'race');
});

test('plan: the calendar date picks the right week and day', () => {
  assert.deepStrictEqual(P.where(new Date(2026, 11, 27)), { week: 1, dow: 0, before: true, after: false, daysToStart: 1 });
  assert.deepStrictEqual(P.where(new Date(2026, 11, 28, 23, 59)), { week: 1, dow: 0, before: false, after: false });
  assert.deepStrictEqual(P.where(new Date(2027, 2, 14, 3, 0)), { week: 11, dow: 6, before: false, after: false });   // DST change day
  assert.deepStrictEqual(P.where(new Date(2027, 5, 13)), { week: 24, dow: 6, before: false, after: false });
  assert.strictEqual(P.where(new Date(2027, 5, 14)).after, true);
  assert.strictEqual(P.daysToRace(new Date(2027, 5, 13)), 0);
  assert.strictEqual(P.daysToRace(new Date(2026, 11, 28)), 167);
});

test('plan: session ids are unique and every bike session points at a real workout', () => {
  assert.strictEqual(new Set(all.map(s => s.id)).size, all.length);
  for (const s of all.filter(x => x.type === 'bike')) assert.ok(WORKOUTS.find(w => w.id === s.workoutId), s.id + ' -> ' + s.workoutId);
});

test('plan: no swimming before week 9, two swims a week after, Friday always off', () => {
  for (const w of WEEKS) {
    const swims = w.days.flat().filter(s => s.type === 'swim').length;
    assert.strictEqual(swims, w.n < 9 ? 0 : 2, 'week ' + w.n);
    assert.strictEqual(w.days[4].length, 0, 'week ' + w.n + ' Friday');
  }
});

test('plan: weekly hours stay between 1.5 and 6.5 and recovery weeks are lighter than the week before', () => {
  const mins = w => w.days.flat().reduce((a, s) => {
    if (s.type === 'bike') { const f = C.flattenWorkout(WORKOUTS.find(x => x.id === s.workoutId), 200); return a + (f.kind === 'ramp' ? 20 : f.duration / 60); }
    return a + P.minutesOf(P.guided(s, { easyMph: 5.5 }), s);
  }, 0);
  for (const w of WEEKS) {
    const h = mins(w) / 60;
    assert.ok(h >= 1.5 && h <= 6.5, 'week ' + w.n + ' is ' + h.toFixed(1) + ' h');
    if (w.recovery) assert.ok(mins(w) < mins(WEEKS[w.n - 2]), 'week ' + w.n + ' should be lighter than week ' + (w.n - 1));
  }
});

test('plan: running builds gradually (no week adds more than 12 minutes to the long run)', () => {
  let prev = null;
  for (const w of WEEKS.slice(0, 23)) {
    const long = w.days[6].find(s => s.type === 'run');
    const run = P.guided(long, { easyMph: 5.5 }).filter(s => s.head === 'EASY RUN').reduce((a, s) => a + s.dur, 0) / 60;
    if (prev != null) assert.ok(run - prev <= 12, 'week ' + w.n + ': ' + prev + ' -> ' + run);
    prev = run;
  }
});

test('plan: guided runs carry a treadmill speed on every block and end with the hip reset', () => {
  const s = WEEKS[8].days[2].find(x => x.type === 'run');           // week 9 Wednesday: steady intervals
  const steps = P.guided(s, { easyMph: 6.0 });
  const run = steps.filter(x => x.head !== 'HIP RESET');
  assert.ok(run.every(x => x.t === 'timed' && x.mph > 0 && x.dur > 0));
  assert.strictEqual(run.find(x => x.head === 'STEADY').mph, 6.4);
  assert.strictEqual(run.find(x => x.head === 'WALK').mph, 3.5);
  assert.strictEqual(steps[steps.length - 1].head, 'HIP RESET');
  assert.strictEqual(run.reduce((a, x) => a + x.dur, 0), (4 + 10 + 4 * 5 + 5 + 4) * 60);
  const brick = WEEKS[12].days[5].find(x => x.type === 'run');       // off the bike: no hip reset, straight to it
  assert.ok(P.guided(brick, {}).every(x => x.head === 'EASY RUN'));
});

test('plan: strength sessions walk every set, with a rest between sets and a weight check after loaded lifts', () => {
  const s = WEEKS[4].days[0].find(x => x.type === 'strength');       // week 5, session A, three sets
  const steps = P.guided(s, {});
  const goblet = steps.filter(x => x.t === 'set' && x.ex === 'goblet');
  assert.deepStrictEqual(goblet.map(x => x.setNo), [1, 2, 3]);
  const i = steps.indexOf(goblet[0]);
  assert.strictEqual(steps[i + 1].head, 'REST');
  assert.strictEqual(steps[steps.indexOf(goblet[2]) + 1].t, 'felt');
  assert.ok(steps.filter(x => x.t === 'felt').every(x => ['db1', 'db2'].includes(P.EX[x.ex].load)));
  assert.notStrictEqual(steps[steps.length - 1].head, 'REST');
  for (const st of steps.filter(x => x.t === 'set')) assert.ok(st.cues.length >= 2 && st.reps);
  const light = P.guided(WEEKS[7].days[0].find(x => x.type === 'strength'), {});     // week 8 is a recovery week
  assert.strictEqual(light.filter(x => x.t === 'set' && x.ex === 'goblet').length, 2);
});

test('plan: dumbbell weights move one SelectTech notch at a time and stay on the dial', () => {
  assert.strictEqual(P.nudge(20, 1), 22.5);
  assert.strictEqual(P.nudge(25, 1), 30);
  assert.strictEqual(P.nudge(5, -1), 5);
  assert.strictEqual(P.nudge(52.5, 1), 52.5);
  for (const k of Object.keys(P.EX)) if (P.EX[k].start) assert.ok(P.NOTCHES.includes(P.EX[k].start), k);
});

test('plan: calendar file has one all-day event per training day', () => {
  const text = P.ics(WEEKS, () => 30);
  const days = WEEKS.reduce((a, w) => a + w.days.filter(d => d.length).length, 0);
  assert.strictEqual((text.match(/BEGIN:VEVENT/g) || []).length, days);
  assert.ok(text.includes('DTSTART;VALUE=DATE:20261228') && text.includes('DTSTART;VALUE=DATE:20270613'));
  assert.ok(text.split('\r\n').every(l => l.length <= 75));
});

test('figures: every exercise, hold, warm-up move and hip stretch has a moving figure', () => {
  const FIG = require('../figures.js');
  for (const k of Object.keys(P.EX)) assert.ok(FIG.has(k), 'no figure for ' + k);
  for (const s of all.filter(x => x.type === 'strength' || x.type === 'run')) {
    for (const st of P.guided(s, {})) {
      if (st.fig) assert.ok(FIG.has(st.fig), st.fig);
      if (st.t === 'set' || st.head === 'HOLD' || st.head === 'WARM-UP') assert.ok(st.fig, s.id + ': ' + st.title);
    }
  }
  const svg = FIG.svg('goblet');
  assert.ok(svg.startsWith('<svg') && svg.includes('<animate') && svg.includes('class="db"'));
  assert.ok(!/NaN|undefined/.test(Object.keys(FIG.FIGS).map(FIG.svg).join('')));
});
