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

const strength = (week, which) => WEEKS[week - 1].days.flat().find(s => s.type === 'strength' && s.which === which);
const str = (week, which, weights) => P.guided(strength(week, which), { weights });
const ids = st => P.blocks(st).filter(b => b.ex).map(b => b.ex);
const work = (st, ex) => st.filter(x => x.ex === ex && !x.rest);
const setCount = (week, which, ex) => new Set(work(str(week, which), ex).map(x => x.setNo)).size;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const SHOULDER = ['sideER', 'pushupplus', 'pulldown'];
const DROPPED = ['bridge', 'clamshell', 'goblet', 'lunge', 'march', 'bandwalk', 'plank'];

test('plan: Strength A moves by phase and week', () => {
  const warm = ['monsterwalk', 'slbridge'];
  const learn = calf => warm.concat('splitsquat0', 'rdl', 'stepup', calf);
  const heavy = pogo => warm.concat(pogo ? ['pogo'] : [], 'splitsquat', 'slrdl', 'stepup', 'slcalf', 'bkcalf');
  for (const w of [1, 2, 3]) assert.deepStrictEqual(ids(str(w, 'A')), learn('calf'), 'week ' + w);
  for (const w of [4, 5]) assert.deepStrictEqual(ids(str(w, 'A')), learn('slcalf'), 'week ' + w);
  assert.deepStrictEqual(ids(str(6, 'A')), heavy(false));
  for (const w of range(7, 22)) assert.deepStrictEqual(ids(str(w, 'A')), heavy(true), 'week ' + w);
  assert.deepStrictEqual(ids(str(23, 'A')), heavy(false));
  assert.deepStrictEqual(ids(str(24, 'A')), warm.concat('splitsquat0', 'calf'));
});

test('plan: Strength B and Core 10 moves by phase and week', () => {
  const tail = ['carry', 'deadbug', 'pallof'];
  for (const w of range(2, 5)) assert.deepStrictEqual(ids(str(w, 'B')), ['slsquat', 'slbridge', 'legraise', 'sideplank'].concat(tail), 'week ' + w);
  for (const w of range(6, 8)) assert.deepStrictEqual(ids(str(w, 'B')), ['slsquat', 'slhipthrust', 'legraise', 'sideplank'].concat(tail), 'week ' + w);
  assert.deepStrictEqual(ids(str(9, 'B')), ['slsquat', 'slhipthrust', 'legraise', 'sideplank'].concat(tail, SHOULDER));
  for (const w of range(10, 23)) assert.deepStrictEqual(ids(str(w, 'B')), ['slsquat', 'slhipthrust', 'sideplankabd'].concat(tail, SHOULDER), 'week ' + w);
  assert.deepStrictEqual(ids(str(2, 'C')), ['deadbug', 'sideplank', 'birddog', 'slbridge']);
  assert.ok(!strength(24, 'B') && !strength(1, 'B'));
});

test('plan: no dropped move, shoulders only in weeks 9-23, hops only from week 7 and never in weeks 23-24', () => {
  for (const k of DROPPED) assert.ok(!P.EX[k], k);
  for (const s of all.filter(x => x.type === 'strength')) {
    const got = ids(P.guided(s, {}));
    assert.ok(!got.some(k => DROPPED.includes(k)), s.id);
    assert.strictEqual(got.some(k => SHOULDER.includes(k)), s.which === 'B' && s.week >= 9 && s.week <= 23, s.id);
    assert.strictEqual(got.includes('pogo'), s.which === 'A' && s.week >= 7 && s.week <= 22, s.id);
  }
});

test('plan: sets and reps, including light weeks, the taper and race week', () => {
  const dose = (w, which, ex) => P.blocks(str(w, which)).find(b => b.ex === ex).dose;
  assert.strictEqual(dose(2, 'A', 'splitsquat0'), '2 × 8 each side');
  assert.strictEqual(dose(4, 'A', 'slcalf'), '2 × 10 each side');
  assert.strictEqual(dose(6, 'A', 'splitsquat'), '3 × 6 each side');
  assert.strictEqual(dose(6, 'A', 'slcalf'), '3 × 8 each side');
  assert.strictEqual(dose(6, 'B', 'slhipthrust'), '3 × 8 each side');
  assert.strictEqual(dose(6, 'B', 'legraise'), '3 × 12 each side');
  assert.strictEqual(dose(6, 'B', 'carry'), '4 × 40 s');
  assert.deepStrictEqual([7, 10, 13, 14, 17].map(w => dose(w, 'A', 'pogo')), ['2 × 15 hops', '3 × 20 hops', '2 × 20 hops', '3 × 25 hops', '2 × 25 hops']);
  assert.deepStrictEqual([10, 12, 14].map(w => dose(w, 'B', 'sideplankabd')), ['3 × 20 s each side', '3 × 25 s each side', '3 × 30 s each side']);
  for (const w of [5, 9, 13, 17, 21]) {
    for (const which of ['A', 'B']) for (const b of P.blocks(str(w, which))) if (b.ex && !['monsterwalk', 'slbridge'].includes(b.ex)) assert.strictEqual(b.sets, 2, w + which + ' ' + b.ex);
  }
  const kick = str(1, 'A');
  assert.deepStrictEqual(work(kick, 'splitsquat0').filter(x => x.side == null).map(x => x.optional), [false, true]);
  assert.strictEqual(setCount(23, 'A', 'splitsquat'), 2);
  assert.ok(P.blocks(str(23, 'B')).filter(b => SHOULDER.includes(b.ex)).every(b => b.sets === 1));
  assert.ok(str(24, 'A').every(x => !x.heavy && x.sets === 1));
});

test('plan: heavy lifts run left, 15 s change, right, 75 s rest, at 4 s a rep', () => {
  const steps = str(6, 'A', { splitsquat: { w: 30 } });
  assert.ok(steps.every(x => x.t === 'timed' && x.dur >= 8));
  const sq = steps.filter(x => x.ex === 'splitsquat');
  assert.deepStrictEqual(sq.map(x => [x.head, x.dur]), [['REST', 30], ['WORK', 24], ['SWITCH SIDES', 15], ['WORK', 24],
    ['REST', 75], ['WORK', 24], ['SWITCH SIDES', 15], ['WORK', 24], ['REST', 75], ['WORK', 24], ['SWITCH SIDES', 15], ['WORK', 24]]);
  assert.deepStrictEqual(work(steps, 'splitsquat').slice(0, 2).map(x => x.side), ['Left side', 'Right side']);
  assert.strictEqual(work(steps, 'slcalf')[0].dur, 32);
  assert.ok(steps.some(x => /Next: Rear-Foot-Raised Split Squat, two dumbbells, 30 pounds each/.test(x.say)));
  assert.notStrictEqual(steps[steps.length - 1].head, 'REST');
  assert.strictEqual(work(str(6, 'B'), 'slsquat')[0].dur, 24);
});

test('plan: every other move keeps its work and rest clocks', () => {
  const learn = str(2, 'A');
  assert.strictEqual(work(learn, 'splitsquat0')[0].dur, 48);               // 8 each side at 3 s
  assert.ok(work(learn, 'splitsquat0')[0].marks.some(m => m.at === 24 && m.say === 'Switch sides.'));
  assert.strictEqual(work(learn, 'rdl')[0].dur, 24);
  const rests = (st, ex) => st.filter(x => x.ex === ex && x.head === 'REST').map(x => x.dur);
  assert.deepStrictEqual(rests(learn, 'rdl'), [30, 45]);
  const pogo = str(8, 'A');
  assert.deepStrictEqual(work(pogo, 'pogo').map(x => x.dur), [8, 8]);      // 15 contacts at 0.5 s
  assert.deepStrictEqual(rests(pogo, 'pogo'), [30, 45]);
  const b = str(10, 'B');
  assert.deepStrictEqual(work(b, 'carry').map(x => [x.dur, x.side]), [[40, 'Left hand'], [40, 'Right hand'], [40, 'Left hand'], [40, 'Right hand']]);
  assert.deepStrictEqual(rests(b, 'carry'), [30, 45, 45, 45]);
  assert.deepStrictEqual(rests(b, 'pushupplus'), [30, 20]);
  assert.strictEqual(work(b, 'sideER')[0].dur, 72);
  assert.strictEqual(work(b, 'sideplankabd')[0].dur, 40);
  assert.ok(str(6, 'C').filter(x => x.head === 'HOLD').every(x => x.dur === 60));      // 30 s each side
});

test('plan: a strength total is the sum of its steps and of its per-exercise times', () => {
  for (const s of all.filter(x => x.type === 'strength')) {
    const steps = P.guided(s, {}), sum = steps.reduce((a, x) => a + x.dur, 0);
    assert.strictEqual(P.secondsOf(steps), sum);
    assert.strictEqual(P.blocks(steps).reduce((a, b) => a + b.sec, 0), sum);
    assert.strictEqual(P.minutesOf(steps, s), Math.round(sum / 60));
  }
});

test('plan: every move used has a name, a why line and cues', () => {
  const used = new Set(all.filter(x => x.type === 'strength').flatMap(s => ids(P.guided(s, {}))));
  assert.deepStrictEqual([...used].sort(), Object.keys(P.EX).sort());
  for (const k of used) {
    const e = P.EX[k];
    assert.ok(e.name && e.load && e.why, k);
    assert.strictEqual(e.cues.length, 3, k);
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
  assert.deepStrictEqual([P.nudge(0, 1, true), P.nudge(5, -1, true), P.nudge(0, -1, true), P.nudge(5, -1)], [5, 0, 0, 5]);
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

test('figures: the ones that exist draw cleanly and move', t => {
  const FIG = require('../figures.js');
  const used = new Set(Object.keys(P.EX));
  for (const s of all.filter(x => x.type === 'strength' || x.type === 'run')) {
    for (const st of P.guided(s, {})) {
      if (st.fig) used.add(st.fig);
      if (s.type === 'strength') assert.ok(st.fig, s.id + ': ' + st.title);
    }
  }
  const missing = [...used].filter(k => !FIG.has(k));
  if (missing.length) t.diagnostic('no figure yet for: ' + missing.join(' '));
  for (const k of used) if (FIG.has(k)) assert.ok(FIG.svg(k).startsWith('<svg') && FIG.svg(k).includes('<animate') && !FIG.svg(k, { pose: 1 }).includes('<animate'), k);
  assert.ok(!/NaN|undefined/.test(Object.keys(FIG.FIGS).map(k => FIG.svg(k)).join('')));
});

// ---------------------------------------------------------------------------
// The plan that adapts
// ---------------------------------------------------------------------------
const iso = (w, d) => P.isoOf(P.dateOf(w, d));
const st = o => Object.assign({ done: {}, moves: {}, skipped: {} }, o);
const find = (weeks, id) => weeks.flatMap(w => w.days.flat()).find(s => s.id === id);

test('adapt: which sessions are hard', () => {
  const hard = id => P.isHard(find(WEEKS, id), WORKOUTS);
  assert.deepStrictEqual(['w10-sun-run', 'w10-tue-run', 'w10-sat-bike', 'w10-mon-str'].map(hard), [true, true, true, true]);
  assert.deepStrictEqual(['w03-tue-run', 'w03-mon-str', 'w10-thu-str', 'w10-sat-core', 'w01-sun-run', 'w02-wed-bike'].map(hard), [false, false, false, false, false, false]);
});

test('adapt: missed sessions, and never two hard sessions on one day', () => {
  // Wednesday of week 10: Monday (heavy Strength A) and Tuesday (intervals) were missed
  const now = iso(10, 2);
  assert.deepStrictEqual(P.missed(WEEKS, now, st()).map(s => s.id), ['w10-mon-str', 'w10-tue-run']);
  assert.deepStrictEqual(P.missed(WEEKS, now, st({ done: { 'w10-mon-str': {} }, skipped: { 'w10-tue-run': true } })), []);
  const strA = find(WEEKS, 'w10-mon-str'), run = find(WEEKS, 'w10-tue-run');
  // Wednesday's ride that week is 3 x 10 threshold: hard, so a hard session is offered tomorrow (Thursday, Strength B)
  assert.strictEqual(P.offerDay(WEEKS, strA, now, st(), WORKOUTS), iso(10, 3));
  // once Strength A has moved to Thursday, Thursday is hard too: nothing free for the run
  assert.strictEqual(P.offerDay(WEEKS, run, now, st({ moves: { 'w10-mon-str': iso(10, 3) } }), WORKOUTS), null);
  // an easy session can always be done today
  assert.strictEqual(P.offerDay(WEEKS, find(WEEKS, 'w10-thu-str'), iso(10, 5), st(), WORKOUTS), iso(10, 5));
  // Friday is a rest day: hard goes to today
  assert.strictEqual(P.offerDay(WEEKS, run, iso(10, 4), st(), WORKOUTS), iso(10, 4));
  // a move is stored beside the plan: the plan itself is untouched, and the session shows on its new day
  const moved = st({ moves: { 'w10-tue-run': iso(10, 4) } });
  assert.deepStrictEqual(P.sessionsOn(WEEKS, iso(10, 4), moved).map(s => s.id), ['w10-tue-run']);
  assert.strictEqual(run.dow, 1);
  assert.deepStrictEqual(P.missed(WEEKS, iso(10, 5), moved).map(s => s.id), ['w10-mon-str', 'w10-wed-bike', 'w10-thu-str', 'w10-tue-run']);
});

test('adapt: time away remap for 7, 13, 14 and 30 days, and from week 22 on', () => {
  assert.strictEqual(P.timeAway(6, 12, 11), null);
  assert.deepStrictEqual(P.timeAway(7, 12, 11), { days: 7, kind: 'repeat', remap: { 12: 11 }, src: 11 });
  assert.deepStrictEqual(P.timeAway(13, 12, 10).remap, { 12: 10 });
  assert.deepStrictEqual(P.timeAway(14, 12, 10), { days: 14, kind: 'back', remap: { 12: 10, 13: 12, 14: 13 }, src: 10 });
  assert.deepStrictEqual(P.timeAway(30, 12, 7).remap, { 12: 7, 13: 10, 14: 12 });
  for (const days of [7, 30]) assert.deepStrictEqual(P.timeAway(days, 22, 18), { days, kind: 'note', remap: {}, src: null });
  assert.deepStrictEqual(P.timeAway(30, 24, 18).remap, {});
  assert.deepStrictEqual(Object.keys(P.timeAway(30, 21, 16).remap), ['21', '22']);          // never the taper
  assert.strictEqual(P.timeAway(10, 2, 1).kind, 'note');                                     // nothing earlier to repeat
});

test('adapt: a remap changes run, bike and strength only, never the calendar, swims or anything upward', () => {
  const remap = P.timeAway(30, 19, 14).remap, weeks = P.adapt(WEEKS, { remap, workouts: WORKOUTS });
  const load = s => s.type === 'run' ? runMin(s) : s.type === 'strength' ? P.secondsOf(P.guided(s, {})) : 0;
  weeks.forEach((w, i) => w.days.forEach((list, d) => {
    assert.deepStrictEqual(list.map(s => [s.id, s.type]), WEEKS[i].days[d].map(s => [s.id, s.type]));
    list.forEach((s, k) => {
      const was = WEEKS[i].days[d][k];
      if (!remap[w.n] || s.type === 'swim') return assert.strictEqual(s, was);
      assert.ok(load(s) <= load(was) + 0.01, s.id);
    });
  }));
  const sun = find(weeks, 'w19-sun-run');
  assert.strictEqual(sun.spec[0].mi, P.LONG[13]);                          // week 14's long run in week 19
  assert.strictEqual(sun.ref, 13);
  for (const r of [9, 13, 18]) {                                           // from a light week, nothing gets heavier
    const out = P.adapt(WEEKS, { remap: { [r]: r - 1 }, workouts: WORKOUTS });
    out[r - 1].days.flat().filter(s => s.type === 'run' || s.type === 'strength').forEach((s, k) =>
      assert.ok(load(s) <= load(WEEKS[r - 1].days.flat().filter(x => x.type === 'run' || x.type === 'strength')[k]) + 0.01, s.id));
  }
  // the race rehearsal stays as written
  const late = P.adapt(WEEKS, { remap: { 22: 19 }, workouts: WORKOUTS });
  assert.strictEqual(find(late, 'w22-sat-bike').workoutId, 'rehearsal');
});

test('adapt: the pace gate table', () => {
  const g = (feels, drift, held) => { const r = P.gateDecide({ feels, drift }, held); return [r.step, r.code]; };
  const cases = [
    [[['easy', 'right'], 3, false], [true, 'ok']],
    [[['easy', 'right'], 5, false], [true, 'ok']],
    [[[], null, false], [true, 'nodata']],
    [[['hard', 'easy'], 3, false], [false, 'hard']],
    [[['easy', 'hard'], null, false], [false, 'hard']],
    [[['hard', 'easy', 'easy'], 3, false], [true, 'ok']],          // only the last two count
    [[['easy'], 8, false], [false, 'drift']],
    [[['easy'], 8, true], [false, 'drift']],
    [[['easy'], 7, false], [false, 'mid']],
    [[['easy'], 6, false], [false, 'mid']],
    [[['easy'], 6, true], [true, 'waited']],
    [[['hard'], 6, true], [false, 'hard']]
  ];
  for (const [[feels, drift, held], want] of cases) assert.deepStrictEqual(g(feels, drift, held), want, JSON.stringify([feels, drift, held]));
});

test('adapt: holds shift later steps, the pace never jumps 0.4, and a hand change clears them', () => {
  assert.deepStrictEqual(P.STEP_WEEKS, [6, 10, 14, 18]);
  const run = (week, feel, drift) => ({ day: iso(week, 6), runType: 'long', feel, drift });
  // two hard long runs before weeks 6 and 7, then fine
  const runs = [run(5, 'hard', 2), run(6, 'hard', 2), run(7, 'easy', 2), run(7, 'easy', 2)];
  let g = P.gateAdvance(null, 6, runs);
  assert.deepStrictEqual([g.released, g.lag, g.log[0].code], [0, 1, 'hard']);
  assert.strictEqual(P.gateOffset(g, 6, 5), 0.2);
  g = P.gateAdvance(g, 8, runs);
  assert.deepStrictEqual([g.released, g.lag, g.log.map(x => x.week + x.code)], [1, 2, ['6hard', '7hard', '8ok']]);
  assert.strictEqual(P.gateOffset(g, 8, 7), 0);
  // the next step was due in week 10 and now waits until 12; looking ahead shows that
  assert.deepStrictEqual([10, 11, 12].map(w => P.gateOffset(g, w, w - 1)), [0.2, 0.2, 0]);
  // away for the whole plan: one step a week at most
  const jump = P.gateAdvance(g, 24, []);
  assert.ok(jump.log.every((x, i) => !i || x.week > jump.log[i - 1].week));
  for (let w = 2; w <= 24; w++) assert.ok(P.gateSteps(jump, w) - P.gateSteps(jump, w - 1) <= 1, 'week ' + w);
  // override: holds gone
  const o = P.gateOverride(P.gateAdvance(null, 6, runs), 6);
  assert.deepStrictEqual([o.released, o.lag, o.log.length, P.gateOffset(o, 6, 5)], [1, 0, 0, 0]);
  // same input, same answer
  assert.deepStrictEqual(P.gateAdvance(null, 12, runs), P.gateAdvance(P.gateAdvance(null, 7, runs), 12, runs));
});

test('adapt: a held pace lowers every run speed that week, and the reason reads as a sentence', () => {
  const g = P.gateAdvance(null, 6, [{ day: iso(5, 6), runType: 'long', drift: 8, feel: 'right' }]);
  const weeks = P.adapt(WEEKS, { gate: g, workouts: WORKOUTS });
  const speeds = (ws, id) => runSteps(find(ws, id), 5).map(x => x.mph);
  assert.deepStrictEqual(speeds(weeks, 'w06-tue-run'), speeds(WEEKS, 'w06-tue-run').map(v => Math.round((v - 0.2) * 10) / 10));
  assert.strictEqual(P.gateText(g.log[0], P.easyPace(g, 6, 5, 5)), 'Easy pace stays at 5.0 this week: your last long run’s heart rate drifted 8%.');
  assert.strictEqual(P.easyPace(g, 6, 5, 5.3), 5.3);
});

test('plan: sighting drills, T1 steps and the open-water checklist', () => {
  for (const w of WEEKS) for (const s of w.days.flat().filter(x => x.type === 'swim')) {
    assert.strictEqual(s.sets.some(x => /sighting/.test(x[2])), s.dow === 0 && w.n >= 19, s.id);
    assert.strictEqual(P.guided(s, {}).some(x => x.title === 'T1 walk-through'), s.dow === 3 && w.n >= 22, s.id);
    assert.strictEqual(!!s.openWater, s.dow === 3 && w.n >= 21 && w.n <= 23, s.id);
  }
  const id = 'w22-thu-swim', open = find(P.adapt(WEEKS, { openWater: { [id]: true } }), id);
  const text = P.guided(open, {}).map(x => x.title + ' ' + x.sub).join(' | ');
  for (const re of [/Never alone/, /Bright cap/, /under 70 F/, /3 deep-water starts/i, /Swim 19 minutes/, /every 6 to 8 strokes/i, /below 60 F/, /T1/]) assert.match(text, re);
});

test('plan: brick practice points from week 19, and the race rehearsal with its race-speed brick', () => {
  const brick = w => find(WEEKS, 'w' + w + '-sat-trun');
  assert.match(brick(19).blurb, /elastic laces/);
  assert.match(brick(20).blurb, /race belt/);
  assert.match(brick(22).blurb, /short quick steps for the first minute/);
  assert.ok(!/Practise/.test(brick(18).blurb));
  const ride = find(WEEKS, 'w22-sat-bike');
  assert.strictEqual(ymd(ride), '2027-05-29');
  assert.strictEqual(ride.workoutId, 'rehearsal');
  const steps = runSteps(brick(22), 5);
  assert.deepStrictEqual(steps.map(x => [x.dur, x.mph]), [[600, P.steadyBase(21)], [600, 6.3]]);
  assert.strictEqual(P.steadyBase(21), 6.3);
  assert.strictEqual(P.steadyMph(null, 22, 5), 6.3);
});
