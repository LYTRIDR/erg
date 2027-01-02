/* ERG training plan: 24 weeks to the Pigman sprint triathlon (Sunday June 13, 2027).
 * Pure data and logic, no DOM. Exposed as globalThis.PLAN (browser) and module.exports (Node tests).
 *
 * The plan is tied to the calendar. Week 1 (from Monday Dec 28, 2026) is the Kickoff week with sessions
 * Fri Jan 1 to Sun Jan 3 only. Every later week: Mon strength A, Tue run, Wed bike, Thu strength B,
 * Fri rest, Sat long ride (+ brick run) and Core 10, Sun long run. Swimming starts April 12.
 *
 * A session is one of:
 *   bike      runs an ERG workout from workouts.js (workoutId)
 *   run       treadmill run, timed blocks with a speed for each
 *   strength  dumbbell + band session, set by set, with rest timers
 *   swim      pool session, a checklist of sets
 *   race      race-day checklist
 * guided(session, prefs) turns any non-bike session into the flat step list the player walks through:
 *   {t:'timed', dur, head, title, sub, tone, mph, say}   counts down and moves on by itself
 *   strength steps are all timed and add {block, ex, fig, setNo, sets, optional, reps, dose, load, cues, marks}
 *   {t:'check', title, sub}                              you tap "Done"
 */
(function (root) {
  'use strict';

  const START = { y: 2026, m: 12, d: 28 };            // Monday, week 1
  const RACE = { y: 2027, m: 6, d: 13 };              // Sunday, week 24
  const WEEKS_N = 24;
  const DAY_MS = 86400000;
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const APP_URL = 'https://lytridr.github.io/erg/';
  const utc = o => Date.UTC(o.y, o.m - 1, o.d);

  // Days since the plan started, using the device's local calendar date (no time-zone drift).
  function dayIndex(date) {
    const d = date || new Date();
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - utc(START)) / DAY_MS);
  }
  // {week: 1..24, dow: 0..6 (Mon..Sun), before: bool, after: bool}
  function where(date) {
    const i = dayIndex(date);
    if (i < 0) return { week: 1, dow: 0, before: true, after: false, daysToStart: -i };
    if (i >= WEEKS_N * 7) return { week: WEEKS_N, dow: 6, before: false, after: true };
    return { week: Math.floor(i / 7) + 1, dow: i % 7, before: false, after: false };
  }
  // A UTC-midnight Date for a plan day; read it with getUTC* so it prints the same everywhere.
  function dateOf(week, dow) { return new Date(utc(START) + ((week - 1) * 7 + dow) * DAY_MS); }
  function daysToRace(date) { return Math.round((utc(RACE) - utc(START)) / DAY_MS) - dayIndex(date); }

  // -------------------------------------------------------------------------
  // Strength: Bowflex SelectTech 552 dumbbells, a band, and the floor.
  // -------------------------------------------------------------------------
  const NOTCHES = [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5];
  // 0 means bodyweight. Moves marked `bare` can go down to it; the first step up from it is 5 lb.
  function nudge(w, dir, bare) {
    if (bare && (w <= 0 ? dir <= 0 : w <= NOTCHES[0] && dir < 0)) return 0;
    if (w <= 0) return NOTCHES[0];
    let i = 0;
    for (let k = 0; k < NOTCHES.length; k++) if (Math.abs(NOTCHES[k] - w) < Math.abs(NOTCHES[i] - w)) i = k;
    return NOTCHES[Math.min(NOTCHES.length - 1, Math.max(0, i + dir))];
  }

  // load: db1 = one dumbbell, db2 = one in each hand, bw = bodyweight, band = resistance band
  // cues: set-up, the movement, the one mistake to avoid. why: one line for the session preview.
  const EX = {
    monsterwalk: { name: 'Monster Walk', load: 'band', unit: 'steps each way',
      why: 'Wakes up the sides of the hips. A warm-up, not strength work.', cues: [
      'Loop band around the balls of your feet, not the knees or ankles. Toes forward.',
      'Soft knees. Take wide steps forward, then the same number back.',
      'Do not let your feet come together and slacken the band.'] },
    slbridge: { name: 'Single-Leg Glute Bridge', load: 'bw', side: true,
      why: 'In EMG studies it works the glutes harder than the two-leg bridge.', cues: [
      'On your back, one foot flat near your hip, the other leg held up.',
      'Lift until hip, knee and shoulder line up. Hold one second.',
      'Do not let the free hip drop.'] },
    pogo: { name: 'Pogo Hops', load: 'bw', unit: 'hops',
      why: 'Small hops helped running economy in some trials; results are mixed.', cues: [
      'Stand tall on both feet. Stop if your Achilles or calves are sore from the last run.',
      'Small quick hops from the ankles, knees nearly straight.',
      'Do not sink into your heels or jump high.'] },
    splitsquat0: { name: 'Split Squat', load: 'db2', start: 15, side: true,
      why: 'Builds the split stance before the back foot goes up on a chair.', cues: [
      'Long stride stance, both feet on the floor, dumbbells at your sides.',
      'Drop the back knee toward the floor, then push up through the front foot.',
      'Do not let the front knee cave inward.'] },
    splitsquat: { name: 'Rear-Foot-Raised Split Squat', load: 'db2', start: 15, side: true,
      why: 'Heavy leg strength improved running and cycling economy in trials; one leg at a time makes dumbbells count.', cues: [
      'Back foot on a chair seat, front foot well forward, dumbbells at your sides.',
      'Lower until the back knee nearly touches, then drive up fast.',
      'Do not push off the back foot.'] },
    rdl: { name: 'Romanian Deadlift', load: 'db2', start: 20,
      why: 'Learns the hip hinge on two legs before it goes to one.', cues: [
      'Dumbbells in front of your thighs, knees soft.',
      'Push your hips back, slide the weights to mid-shin, then stand.',
      'Do not round your back.'] },
    slrdl: { name: 'Single-Leg Romanian Deadlift', load: 'db1', start: 15, side: true,
      why: 'Hamstring and glute strength; in EMG studies the side of the hip works hard too.', cues: [
      'Stand on one leg, one dumbbell. Touch a wall with the free hand if you need to.',
      'Push your hips back as the free leg reaches behind, then stand.',
      'Do not let your hips open to the side.'] },
    stepup: { name: 'Step-Up', load: 'db2', start: 10, side: true, bare: true,
      why: 'A one-leg push; in EMG studies it works the back and side of the hip.', cues: [
      'Whole foot on a sturdy step or chair that will not slide. Dumbbells at your sides.',
      'Step up tall, then take three seconds to lower.',
      'Do not spring off the bottom foot.'] },
    calf: { name: 'Calf Raise', load: 'db2', start: 15,
      why: 'Gets the calves used to load before they work one at a time.', cues: [
      'Stand on both feet, dumbbells at your sides.',
      'Rise onto the balls of your feet, pause, lower over three seconds.',
      'Do not bounce at the bottom.'] },
    slcalf: { name: 'Single-Leg Calf Raise', load: 'db1', start: 15, side: true,
      why: 'Calf raises were part of heavy programs that helped runners in trials.', cues: [
      'Forefoot on a step, knee straight, dumbbell in one hand, other hand holding on.',
      'Rise high, pause, lower your heel over three seconds.',
      'Do not cut the range short or bounce.'] },
    bkcalf: { name: 'Bent-Knee Calf Raise', load: 'db1', start: 15, side: true,
      why: 'Aims more load at the deeper calf muscle (soleus). Reasoning, not proven in trials.', cues: [
      'Forefoot on a step, knee bent about 30 degrees, dumbbell in one hand, other hand holding on.',
      'Rise high, pause, lower over three seconds.',
      'Do not let the knee straighten as you rise.'] },
    slsquat: { name: 'Single-Leg Squat to Chair', load: 'db1', start: 0, side: true, bare: true,
      why: 'In EMG studies it works the back and side of the hip hard.', cues: [
      'Stand on one leg just in front of a chair, other foot held forward.',
      'Sit back slowly until you touch the seat, then stand. A dumbbell at the chest once 6 is easy.',
      'Do not let the knee fall inward.'] },
    slhipthrust: { name: 'Single-Leg Hip Thrust', load: 'db1', start: 20, side: true,
      why: 'Loads the glute on one leg. Not tested on its own for performance.', cues: [
      'Shoulders on a couch or chair edge that cannot slide, dumbbell on the working hip.',
      'One foot down, lift the hips level, hold, and lower.',
      'Do not arch your low back to get higher.'] },
    legraise: { name: 'Side-Lying Leg Raise', load: 'band', side: true,
      why: 'In EMG studies it works the side of the hip.', cues: [
      'Band at the ankles. Lie on your side, legs straight, top leg slightly behind you.',
      'Lift the top leg, toes forward or slightly down, and lower slowly.',
      'Do not turn your toes up or roll your hips back.'] },
    sideplank: { name: 'Side Plank', load: 'bw', hold: true, side: true,
      why: 'Trains the side of the trunk and hip, a step toward the leg-lift version.', cues: [
      'Elbow under shoulder, feet stacked.',
      'Lift your hips until your body is straight, and breathe.',
      'Do not let your hips sag or roll.'] },
    sideplankabd: { name: 'Side Plank with Leg Lift', load: 'bw', hold: true, side: true,
      why: 'Among the highest side-hip muscle activity in EMG studies.', cues: [
      'Side plank on your elbow. Bend the bottom knee if you need an easier start.',
      'Lift the top leg to about hip height and hold it there.',
      'Do not let your hips drop.'] },
    carry: { name: 'Suitcase Carry', load: 'db1', start: 35,
      why: 'Carrying on one side works the back and trunk muscles in EMG studies.', cues: [
      'One heavy dumbbell in one hand. The hands swap each set.',
      'Walk tall with level shoulders.',
      'Do not lean toward or away from the weight.'] },
    deadbug: { name: 'Dead Bug', load: 'bw', side: true,
      why: 'Trunk control practice. Not proven to make you faster.', cues: [
      'On your back, arms up, knees over hips.',
      'Lower one arm and the opposite leg slowly, then return.',
      'Do not let your low back arch off the floor.'] },
    birddog: { name: 'Bird Dog', load: 'bw', side: true,
      why: 'Gentle trunk control. Not proven to make you faster.', cues: [
      'Hands under shoulders, knees under hips.',
      'Reach one arm and the opposite leg until level. Hold two seconds.',
      'Do not let your hips tip.'] },
    pallof: { name: 'Pallof Press', load: 'band', side: true,
      why: 'Practice at resisting a twist. Common practice, little direct evidence.', cues: [
      'Band anchored at chest height. Stand side-on, hands at your chest.',
      'Press straight out, hold two seconds, bring it back.',
      'Do not let the band turn you.'] },
    sideER: { name: 'Side-Lying External Rotation', load: 'db1', start: 5, side: true,
      why: 'Shoulder preparation for swimming. Proof that it prevents injury is limited.', cues: [
      'Lie on your side, top elbow bent and resting against your ribs, light dumbbell.',
      'Rotate the weight up slowly and lower it more slowly.',
      'Do not let the elbow leave your side.'] },
    pushupplus: { name: 'Push-Up Plus', load: 'bw',
      why: 'In EMG studies it works the muscle that steadies the shoulder blade.', cues: [
      'Push-up position, hands under shoulders. Knees down if needed.',
      'Do a push-up, then push a little further to spread your shoulder blades.',
      'Do not let your hips sag.'] },
    pulldown: { name: 'Straight-Arm Pulldown', load: 'band',
      why: 'A swim-like pull for the back muscles before pool work.', cues: [
      'Band anchored high in a door. Stand facing it, arms straight out in front.',
      'Pull your hands down to your thighs, then return slowly.',
      'Do not bend your elbows or shrug.'] }
  };
  const HEAVY_NOTE = 'Pick a weight where the last rep is hard but clean. If all sets felt easy, go up next time.';

  // Reference week 0 is the Kickoff week (app week 1); reference week n is app week n + 1.
  // Learn = app weeks 1-5, Heavy = 6-22, Taper = 23, Race week = 24.
  const LIGHT = [4, 8, 12, 16, 20];
  const HEAVY_FROM = 5, TAPER = 22, RACE_REF = 23;
  const STRENGTH = {
    A: { name: 'Strength A · Legs' },
    B: { name: 'Strength B · Hips and trunk' },
    C: { name: 'Core 10' }
  };
  const hasShoulders = ref => ref >= 8 && ref <= TAPER;           // app weeks 9-23
  // Main-lift sets. {sets, optional}: optional = the last set may be skipped.
  function setsFor(ref) {
    if (ref === 0) return { sets: 2, optional: true };
    if (ref === RACE_REF) return { sets: 1, optional: false };
    return { sets: ref < HEAVY_FROM || ref === TAPER || LIGHT.includes(ref) ? 2 : 3, optional: false };
  }
  const isRecovery = w => LIGHT.includes(w - 1);

  // The moves of one strength session, in order. Each is
  // {id, sets, optional, reps | hold (s per side), heavy, warm, alt (hands swap each set), shoulder}
  function routine(ref, which) {
    const heavy = ref >= HEAVY_FROM && ref <= TAPER, light = LIGHT.includes(ref);
    if (which === 'C') return [['deadbug', { reps: 8 }], ['sideplank', { hold: 30 }], ['birddog', { reps: 8 }], ['slbridge', { reps: 10 }]]
      .map(m => Object.assign({ id: m[0], sets: 2, optional: false }, m[1]));
    const out = [], taperB = which === 'B' && ref === TAPER;
    // A move written for n sets: 2 at most in light weeks and the taper (optional second in the B taper).
    const add = (id, n, o) => {
      let sets = light || ref === TAPER ? Math.min(2, n) : n, optional = taperB && sets === 2 && id !== 'carry';
      if (ref === 0) { sets = 2; optional = true; }
      if (ref === RACE_REF) { sets = 1; optional = false; }
      out.push(Object.assign({ id, sets, optional }, o));
    };
    const warm = (id, reps) => out.push({ id, sets: 1, optional: false, reps, warm: true });
    const main = setsFor(ref).sets;
    const lift = (id, reps, o) => add(id, main, Object.assign({ reps, heavy }, o));
    if (which === 'A') {
      warm('monsterwalk', 10); warm('slbridge', 8);
      if (ref === RACE_REF) { lift('splitsquat0', 8); lift('calf', 10); return out; }
      if (ref >= 6 && ref < TAPER) add('pogo', ref >= 9 ? 3 : 2, { reps: ref >= 13 ? 25 : ref >= 9 ? 20 : 15 });
      lift(heavy ? 'splitsquat' : 'splitsquat0', heavy ? 6 : 8);
      lift(heavy ? 'slrdl' : 'rdl', heavy ? 6 : 8);
      lift('stepup', heavy ? 6 : 8);
      lift(heavy || ref >= 3 ? 'slcalf' : 'calf', heavy ? 8 : 10);
      if (heavy) lift('bkcalf', 8);
      return out;
    }
    lift('slsquat', 6);
    if (heavy) lift('slhipthrust', 8); else lift('slbridge', 10);
    if (ref < 9) {                                            // app weeks 1-9
      add('legraise', 3, { reps: 12 });
      add('sideplank', 2, { hold: 25 });
    } else add('sideplankabd', 3, { hold: ref >= 13 ? 30 : ref >= 11 ? 25 : 20 });
    add('carry', 4, { sec: 40, alt: true });
    add('deadbug', 2, { reps: 8 });
    add('pallof', 2, { reps: 10 });
    if (hasShoulders(ref)) {
      const once = ref === TAPER ? 1 : 2;
      for (const [id, reps] of [['sideER', 12], ['pushupplus', 10], ['pulldown', 12]]) out.push({ id, sets: once, optional: false, reps, shoulder: true });
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // Runs (treadmill). Speeds are absolute mph, written for an easy pace of 5.0;
  // the app's easy-pace setting shifts every one of them by the same amount.
  // A run spec is a flat list of [kind, minutes, mph, group] or {kind, mi, mph}.
  // -------------------------------------------------------------------------
  const KIND = {
    e: { head: 'EASY RUN', title: 'Run easy', tone: 'easy', feel: 'You can talk in full sentences.' },
    r: { head: 'RECOVER', title: 'Recover', tone: 'rest', feel: 'Easy jog. Get your breath back.' },
    s: { head: 'STEADY', title: 'Run steady', tone: 'work', feel: 'Short sentences only.' },
    h: { head: 'FASTER', title: 'Run faster', tone: 'hard', feel: 'Hard but under control.' },
    st: { head: 'STRIDE', title: 'Stride', tone: 'hard', feel: 'Fast and smooth, not a sprint.' }
  };
  const BASE_EASY = 5.0;
  const round1 = v => Math.round(v * 10) / 10;
  const shifted = (mph, easyMph) => round1(mph + (easyMph - BASE_EASY));

  const easyRun = (min, mph) => [['e', min, mph]];
  // easy opening, then reps with recoveries between them, then easy to the stated total
  function intervals(total, open, mph, reps, on, onMph, off, offMph, kind) {
    const mid = [];
    for (let i = 0; i < reps; i++) {
      const g = reps > 1 ? 'Rep ' + (i + 1) + ' of ' + reps : '';
      mid.push([kind || 'h', on, onMph, g]);
      if (i < reps - 1) mid.push(['r', off, offMph, g]);
    }
    const used = mid.reduce((a, x) => a + x[1], 0);
    const first = Math.min(open, total - used), last = total - used - first;
    const out = [['e', first, mph]].concat(mid);
    if (last > 0) out.push(['e', last, mph]);
    return out;
  }
  // strides: onSec fast, then offSec easy, four times, with `tail` minutes of easy running after
  function strides(total, mph, fast, onSec, offSec, tail) {
    const mid = [];
    for (let i = 0; i < 4; i++) { const g = 'Stride ' + (i + 1) + ' of 4'; mid.push(['st', onSec / 60, fast, g], ['r', offSec / 60, mph, g]); }
    const first = total - 4 * (onSec + offSec) / 60 - tail;
    return [['e', first, mph]].concat(mid, tail ? [['e', tail, mph]] : []);
  }
  // Easy run speed (mph) by reference week.
  const E = [5.0, 5.0, 5.0, 5.0, 5.0, 5.2, 5.2, 5.2, 5.2, 5.4, 5.4, 5.4, 5.4, 5.6, 5.6, 5.6, 5.6, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8];
  // Tuesday run by reference week 1..23: [title, spec]
  const TUE = [null,
    /* 1*/ ['20 min easy', easyRun(20, 5.0)],
    /* 2*/ ['22 min easy', easyRun(22, 5.0)],
    /* 3*/ ['25 min with 4 strides', strides(25, 5.0, 6.5, 20, 40, 1)],
    /* 4*/ ['20 min easy', easyRun(20, 5.0)],
    /* 5*/ ['25 min with 4 strides', strides(25, 5.2, 6.8, 20, 40, 0)],
    /* 6*/ ['28 min, 6 × 1 min faster', intervals(28, 10, 5.2, 6, 1, 6.0, 1, 5.0).slice()],
    /* 7*/ ['30 min, 8 × 1 min faster', null],
    /* 8*/ ['22 min easy', easyRun(22, 5.2)],
    /* 9*/ ['30 min, 3 × 5 min', intervals(30, 10, 5.4, 3, 5, 6.0, 2, 5.0)],
    /*10*/ ['32 min, 4 × 5 min', intervals(32, 10, 5.4, 4, 5, 6.0, 2, 5.0)],
    /*11*/ ['34 min, 2 × 10 min', intervals(34, 8, 5.4, 2, 10, 6.0, 3, 5.0)],
    /*12*/ ['25 min easy', easyRun(25, 5.4)],
    /*13*/ ['35 min, 3 × 8 min', intervals(35, 8, 5.6, 3, 8, 6.2, 2, 5.2)],
    /*14*/ ['35 min, 5 × 3 min', intervals(35, 10, 5.6, 5, 3, 6.6, 2, 5.2)],
    /*15*/ ['36 min, 20 min steady', intervals(36, 8, 5.6, 1, 20, 6.2, 0, 0, 's')],
    /*16*/ ['25 min easy', easyRun(25, 5.6)],
    /*17*/ ['38 min, 2 × 12 min', intervals(38, 8, 5.8, 2, 12, 6.3, 3, 5.4)],
    /*18*/ ['38 min, 6 × 3 min', intervals(38, 10, 5.8, 6, 3, 6.8, 2, 5.4)],
    /*19*/ ['40 min, 25 min steady', intervals(40, 8, 5.8, 1, 25, 6.3, 0, 0, 's')],
    /*20*/ ['25 min easy', easyRun(25, 5.8)],
    /*21*/ ['35 min, 3 × 6 min', intervals(35, 10, 5.8, 3, 6, 6.5, 2, 5.4)],
    /*22*/ ['30 min, 3 × 4 min', intervals(30, 10, 5.8, 3, 4, 6.5, 2, 5.4)],
    /*23*/ ['20 min with 4 pickups', strides(20, 5.8, 6.5, 30, 30, 1)]
  ];
  // Reference weeks 6 and 7 are written as "N × (1 min fast, 1 min slow)": every rep has its slow minute.
  function pairs(total, open, mph, reps) {
    const mid = [];
    for (let i = 0; i < reps; i++) { const g = 'Rep ' + (i + 1) + ' of ' + reps; mid.push(['h', 1, 6.0, g], ['r', 1, 5.0, g]); }
    const first = Math.min(open, total - 2 * reps), last = total - 2 * reps - first;
    return [['e', first, mph]].concat(mid, last > 0 ? [['e', last, mph]] : []);
  }
  TUE[6][1] = pairs(28, 10, 5.2, 6);
  TUE[7][1] = pairs(30, 10, 5.2, 8);

  // Sunday long run, miles, by reference week 1..22.
  const LONG = [null, 2.0, 2.25, 2.5, 2.0, 2.75, 3.0, 3.25, 2.5, 3.5, 3.75, 4.0, 3.0, 4.0, 4.25, 4.5, 3.5, 4.7, 5.0, 5.0, 3.5, 3.0, 3.5];
  // Brick runs off the Saturday ride: reference week -> [minutes, mph]
  const BRICK = { 11: [10, 5.4], 14: [10, 5.8], 17: [15, 6.0], 18: [10, 6.0], 19: [15, 6.2], 21: [20, 6.3], 22: [10, 6.3] };

  // -------------------------------------------------------------------------
  // Bike: [Wednesday, Saturday] by reference week 1..22. Ids come from workouts.js.
  // -------------------------------------------------------------------------
  const BIKES = [null,
    ['end45', 'end45'], ['tempo3x10', 'end60'], ['ss3x8', 'end60'], ['rec45', 'end45'],
    ['ss3x8', 'end60'], ['ss3x12', 'end75'], ['ss4x10', 'end75'], ['ramp', 'end60'],
    ['ss3x12', 'end75'], ['thr3x10', 'end90'], ['ss2x20', 'end75'], ['rec45', 'end60'],
    ['thr4x8', 'end90'], ['vo2_5x3', 'tri703'], ['ou3x9', 'end90'], ['ramp', 'end60'],
    ['vo2_4x4', 'brick'], ['thr2x15', 'end90'], ['trisprint', 'tempo2x20'], ['end45', 'end60'],
    ['vo2_5x3', 'rehearsal'], ['ss3x8', 'trisprint']
  ];

  // -------------------------------------------------------------------------
  // Swim (from April 12), yards. [reps, distance, what, rest seconds]. By reference week: {A: Monday, B: Thursday}
  // -------------------------------------------------------------------------
  const SWIMS = {
    15: { A: [[8, 50, 'easy', 30]], B: [[4, 100, 'freestyle, steady', 45]] },
    16: { A: [[1, 200, 'easy', 30], [6, 50, 'freestyle, steady', 30]], B: [[5, 100, 'freestyle, steady', 30]] },
    17: { A: [[3, 200, 'freestyle, steady', 45]], B: [[1, 300, 'freestyle, steady', 30], [6, 50, 'freestyle, steady', 30]] },
    18: { A: [[4, 150, 'freestyle, steady', 30], [1, 100, 'easy', 0]], B: [[1, 400, 'freestyle, without stopping', 45], [6, 50, 'freestyle, steady', 30]] },
    19: { A: [[8, 100, 'freestyle, steady', 20]], B: [[1, 500, 'freestyle, without stopping', 60], [1, 300, 'easy', 0]] },
    20: { A: [[1, 600, 'easy, any mix', 0]], B: [[1, 400, 'freestyle, without stopping', 45], [4, 50, 'freestyle, steady', 30]] },
    21: { A: [[6, 150, 'freestyle, steady', 30]], B: [[1, 750, 'freestyle, without stopping', 60], [1, 150, 'easy', 0]] },
    22: { A: [[1, 500, 'freestyle, steady', 45], [4, 50, 'fast', 30]], B: [[2, 250, 'at race effort', 45]] },
    23: { A: [[1, 300, 'easy', 30], [4, 25, 'fast', 20]], B: [[1, 300, 'very easy', 0]] }
  };
  const swimYards = sets => sets.reduce((a, s) => a + s[0] * s[1], 0);

  // -------------------------------------------------------------------------
  // Guided step builders
  // -------------------------------------------------------------------------
  const mmss = sec => { sec = Math.round(sec); return sec % 60 ? (sec >= 60 ? Math.floor(sec / 60) + ' min ' : '') + (sec % 60) + ' sec' : (sec / 60) + ' min'; };

  function runSteps(spec, easyMph, opts) {
    opts = opts || {};
    const out = [];
    for (const item of spec) {
      const long = !Array.isArray(item);
      const kind = long ? item.kind : item[0], k = KIND[kind];
      const mph = shifted(long ? item.mph : item[2], easyMph);
      // a long run is a distance: its minutes follow from the speed
      const total = long ? Math.round(item.mi / mph * 60) * 60 : Math.round(item[1] * 60);
      if (total <= 0) continue;
      // Long easy blocks are cut into 10-minute pieces so there is a form check along the way.
      const pieces = kind === 'e' && total > 900 ? Math.ceil(total / 600) : 1;
      for (let p = 0; p < pieces; p++) {
        const dur = p < pieces - 1 ? 600 : total - 600 * (pieces - 1);
        const form = p > 0 ? 'Form check: stand tall, hips forward, short quick steps.' : k.feel;
        out.push({ t: 'timed', dur, head: k.head, title: k.title, tone: k.tone, mph, sub: form,
          group: (!long && item[3]) || (pieces > 1 ? 'Part ' + (p + 1) + ' of ' + pieces : ''),
          say: k.title + ', ' + mmss(dur) + '. Treadmill at ' + mph.toFixed(1) + '.' + (p > 0 ? ' Form check. Stand tall, quick steps.' : '') });
      }
    }
    if (opts.hips) for (const h of HIP_RESET) out.push(Object.assign({ t: 'timed', tone: 'rest', head: 'HIP RESET', say: h.title + ', ' + mmss(h.dur) + '.' }, h));
    return out;
  }
  // Five minutes after every run. Stretches the front of the hip, then wakes up the glutes.
  const HIP_RESET = [
    { dur: 20, title: 'Get on the floor', sub: 'Step off the treadmill. Left knee down on something soft, right foot forward.' },
    { dur: 45, fig: 'hipflexor', title: 'Hip flexor stretch, left knee down', sub: 'Tuck your tailbone and squeeze the left glute. Lean forward only a little. You should feel it in the front of the left hip.' },
    { dur: 45, fig: 'hipflexor', title: 'Hip flexor stretch, right knee down', sub: 'Switch legs. Tuck, squeeze the right glute, tall chest.' },
    { dur: 40, fig: 'bridge', title: 'Glute bridge hold', sub: 'On your back, knees bent. Lift your hips and hold. Squeeze glutes, not your low back.' },
    { dur: 30, fig: 'figure4', title: 'Figure-four stretch, left', sub: 'On your back. Left ankle over right knee, pull the right thigh toward you.' },
    { dur: 30, fig: 'figure4', title: 'Figure-four stretch, right', sub: 'Switch sides.' }
  ];
  const WARMUP = [
    { dur: 40, fig: 'marchnb', title: 'March in place', sub: 'Knees up to hip height, arms swinging.' },
    { dur: 40, fig: 'squat', title: 'Bodyweight squats', sub: 'Slow and easy. Sit back, stand tall.' },
    { dur: 40, fig: 'hinge', title: 'Hip hinges', sub: 'Hands on hips, knees soft. Push your hips back, flat back, stand up.' },
    { dur: 40, fig: 'armcircles', title: 'Arm circles', sub: 'Big circles, forward then backward.' }
  ];

  // Hands-free timings (seconds): every set has a work clock and a rest clock, so nothing needs a tap.
  // Heavy main lifts: 4 s a rep, one side, a 15 s changeover, the other side, then 75 s rest.
  // Everything else: 3 s a rep ("each side" counts twice), 45 s rest with dumbbells, 20 s without.
  const PER_REP = 3, PER_REP_HEAVY = 4, PER_HOP = 0.5, STEPS_SEC = 40, MIN_WORK = 20;
  const REST_SET = 20, REST_SET_DB = 45, REST_HEAVY = 75, REST_HOP = 45, CHANGE_SIDES = 15, REST_CHANGE = 30, GET_READY = 10;
  const isDb = load => load === 'db1' || load === 'db2';
  const weightOf = (id, weights) => { const w = weights && weights[id]; return w && isFinite(w.w) ? w.w : EX[id].start; };
  // What a move uses this session: the single-leg squat is bodyweight until the Heavy phase.
  const loadOf = (id, heavy) => (id === 'slsquat' && !heavy ? 'bw' : EX[id].load);
  function equipment(id, weights, load) {
    load = load || EX[id].load;
    if (load === 'band') return 'resistance band';
    const w = isDb(load) ? weightOf(id, weights) : 0;
    if (!w) return 'no weight';
    return load === 'db1' ? 'one dumbbell, ' + w + ' pounds' : 'two dumbbells, ' + w + ' pounds each';
  }

  // Every step is timed. `block` names the exercise a step belongs to (a rest before a new exercise
  // belongs to that new one), so per-exercise times add up to the session total.
  function strengthSteps(ref, which, weights) {
    const out = [], core10 = which === 'C', moves = routine(ref, which);
    const repText = m => {
      const ex = EX[m.id];
      if (m.hold) return m.hold + ' s each side';
      if (m.sec) return m.sec + ' s';
      return m.reps + (ex.unit ? ' ' + ex.unit : ex.side ? ' each side' : '');
    };
    // the work for one set: one step, or two for a heavy one-sided lift
    function work(m) {
      const ex = EX[m.id];
      const half = (dur, say) => [{ at: Math.round(dur / 2), say }];
      if (m.hold) return [{ dur: m.hold * 2, marks: [{ at: m.hold, say: 'Switch sides.' }] }];
      if (m.sec) return [{ dur: m.sec, marks: half(m.sec, 'Halfway.') }];
      if (m.id === 'pogo') return [{ dur: Math.ceil(m.reps * PER_HOP), marks: [] }];
      if (m.id === 'monsterwalk') return [{ dur: STEPS_SEC, marks: half(STEPS_SEC, 'Now back the other way.') }];
      if (m.heavy && ex.side) {
        const dur = Math.max(MIN_WORK, m.reps * PER_REP_HEAVY);
        return ['Left', 'Right'].map(side => ({ dur, side, marks: half(dur, 'Halfway.') }));
      }
      const dur = Math.max(MIN_WORK, m.reps * (m.heavy ? PER_REP_HEAVY : PER_REP) * (ex.side ? 2 : 1));
      return [{ dur, marks: half(dur, ex.side ? 'Switch sides.' : 'Halfway.') }];
    }
    const restOf = m => (m.heavy ? REST_HEAVY : m.id === 'pogo' ? REST_HOP : isDb(loadOf(m.id, m.heavy)) ? REST_SET_DB : REST_SET);

    const order = [];                                       // [move, set number]
    if (core10) for (let n = 1; n <= 2; n++) for (const m of moves) order.push([m, n]);
    else for (const m of moves) for (let n = 1; n <= m.sets; n++) order.push([m, n]);

    if (which === 'B') WARMUP.forEach(w => out.push({ t: 'timed', block: 'wu-' + w.fig, fig: w.fig, title: w.title, head: 'WARM-UP', tone: 'easy', dur: w.dur,
      setNo: 1, sets: 1, reps: w.dur + ' s', dose: w.dur + ' s', load: 'bw', cues: [w.sub], marks: [], say: 'Warm up. ' + w.title + '. ' + w.sub }));

    let prev = null;
    order.forEach(([m, n]) => {
      const id = m.id, ex = EX[id], sets = m.sets, load = loadOf(id, m.heavy), cues = ex.cues, changed = prev !== id;
      const optional = m.optional && n === sets && sets > 1;
      const dose = sets + ' × ' + repText(m);
      const common = { t: 'timed', block: id, ex: id, fig: id, title: ex.name, setNo: n, sets, optional, reps: repText(m), dose, load, cues,
        heavy: !!m.heavy, warm: !!m.warm, note: m.heavy && isDb(load) ? HEAVY_NOTE : '' };
      const next = ex.name + ', ' + equipment(id, weights, load);
      const rest = (dur, say, extra) => out.push(Object.assign({}, common, { head: 'REST', tone: 'rest', rest: true, dur, marks: [], say }, extra));
      if (!prev && !out.length) rest(GET_READY, 'Get ready. ' + next + '.', { head: 'GET READY', optional: false });
      else rest(changed ? REST_CHANGE : restOf(m), 'Rest. Next: ' + (changed ? next : 'set ' + n + ' of ' + sets) + '.');
      const hand = m.alt ? (n % 2 ? 'Left' : 'Right') : '';
      work(m).forEach((w, k) => {
        if (k) rest(CHANGE_SIDES, 'Switch sides.', { head: 'SWITCH SIDES', change: true });
        let say = n === 1 ? ex.name + '. ' + sets + (sets === 1 ? ' set of ' : ' sets of ') + repText(m).replace(/ s\b/, ' seconds') + '. ' + cues[0] : ex.name + ', set ' + n + '. Go.';
        if (hand) say += ' ' + hand + ' hand.';
        if (w.side) say = k ? w.side + ' side. Go.' : say + ' ' + w.side + ' side first.';
        out.push(Object.assign({}, common, { head: m.hold ? 'HOLD' : m.warm ? 'WARM-UP' : 'WORK', tone: 'work', dur: w.dur, marks: w.marks, say },
          w.side ? { side: w.side + ' side' } : hand ? { side: hand + ' hand' } : null));
      });
      prev = id;
    });
    return out;
  }
  const secondsOf = steps => steps.reduce((a, s) => a + (s.t === 'timed' ? s.dur : 0), 0);
  // One entry per exercise, in order: {block, title, dose, sec, sets, load, ex, fig}
  function blocks(steps) {
    const out = [], by = {};
    for (const s of steps) {
      if (!s.block) continue;
      if (!by[s.block]) out.push(by[s.block] = { block: s.block, ex: s.ex || null, fig: s.fig, title: s.title, dose: s.dose, load: s.load, sets: s.sets, sec: 0, optional: false });
      by[s.block].sec += s.dur;
      by[s.block].optional = by[s.block].optional || !!s.optional;
    }
    return out;
  }

  function swimSteps(sets) {
    return sets.map((s, i) => ({ t: 'check', head: 'SWIM', group: 'Set ' + (i + 1) + ' of ' + sets.length,
      title: (s[0] > 1 ? s[0] + ' × ' : '') + s[1] + ' yards', sub: cap(s[2]) + '.' + (s[3] ? ' Rest ' + s[3] + ' seconds' + (s[0] > 1 ? ' after each one.' : ' when you finish.') : '') }));
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  const RACE_STEPS = [
    ['Eat and drink', 'Normal breakfast two to three hours before the start. Sip water. Nothing new today.'],
    ['Set up transition', 'Rack the bike in an easy gear. Lay out helmet (straps open), glasses, bike shoes, run shoes, race belt with number. Walk from the swim exit to your rack, and from your rack to the bike exit, so you can find it at speed.'],
    ['Warm up', 'Ten minutes easy jog, then get in the water if they allow it and swim a few minutes with four short pickups.'],
    ['Swim 500 m', 'Start to the side or a few rows back. The first 100 will feel fast: breathe out fully and settle into your long stroke. Sight every 6 strokes.'],
    ['T1', 'Helmet on and buckled before you touch the bike. Run to the mount line.'],
    ['Bike 25 km', 'First five minutes easy to let your breathing settle. Then hold the effort from the Sprint Tri Race Sim, about 90 to 95 percent of FTP. Drink. Spin an easier gear the last two minutes.'],
    ['T2', 'Rack the bike first, then helmet off. Shoes, belt, go.'],
    ['Run 5 k', 'The first half mile will feel strange. Short quick steps, tall hips. Build through mile two and empty the tank in the last half mile.'],
    ['Finish', 'Done. Eat, drink, and tell someone how it went.']
  ];

  // Steps for any non-bike session. prefs: {easyMph, weights}
  function guided(session, prefs) {
    const easy = (prefs && prefs.easyMph) || BASE_EASY;
    if (session.type === 'run') return runSteps(session.spec, round1(easy - (session.off || 0)), { hips: session.hips });    // off: pace gate hold
    if (session.type === 'strength') return strengthSteps(refOf(session), session.which, prefs && prefs.weights);
    if (session.type === 'swim') return (session.open ? openWaterSteps(session) : swimSteps(session.sets)).concat(session.t1 ? [Object.assign({}, T1_STEP)] : []);
    if (session.type === 'race') return RACE_STEPS.map((r, i) => ({ t: 'check', head: 'RACE DAY', group: 'Step ' + (i + 1) + ' of ' + RACE_STEPS.length, title: r[0], sub: r[1] }));
    return [];
  }
  // Minutes for a step list: timed steps as written, a minute per 50 yards of swimming plus its rests.
  function minutesOf(steps, session) {
    if (session && session.type === 'swim') return Math.round(swimYards(session.sets) / 50 + session.sets.reduce((a, s) => a + s[0] * s[3], 0) / 60);
    let sec = 0;
    for (const s of steps) sec += s.t === 'timed' ? s.dur : 10;
    return Math.round(sec / 60);
  }

  const refOf = s => (s.ref != null ? s.ref : s.week - 1);
  // Open water instead of the pool (app weeks 21-23, Thursday). Same TIME as the pool session, not the distance.
  function openWaterSteps(session) {
    const min = minutesOf([], { type: 'swim', sets: session.sets });
    const list = [
      ['Check it is safe', 'Never alone: someone swimming with you, or watching from shore or a boat. Skip open water if it is below 60 F.'],
      ['Bright cap on', 'A bright cap so boats and your buddy can see you.'],
      ['Wetsuit check', 'Wear a wetsuit if the water is under 70 F. Practise taking it off when you get out.'],
      ['3 deep-water starts', 'Start where you cannot stand, three times. Float, then swim off calmly.'],
      ['Swim ' + min + ' minutes', 'Go by time, not distance: ' + min + ' minutes, the same as the pool session.'],
      ['Sight as you go', 'Every 6 to 8 strokes, lift your eyes to something tall on shore.']
    ];
    return list.map((r, i) => ({ t: 'check', head: 'OPEN WATER', group: 'Step ' + (i + 1) + ' of ' + list.length, title: r[0], sub: r[1] }));
  }
  const T1_STEP = { t: 'check', head: 'T1 PRACTICE', group: 'Swim to bike', title: 'T1 walk-through',
    sub: 'Wetsuit off (if you used one). Helmet on and fastened before you touch the bike. Run with the bike to the mount line.' };
  const SIGHTING = [4, 25, 'sighting drill: lift your eyes forward every 6 strokes', 20];
  // One more brick practice point each brick week from app week 19.
  const PRACTICE = {
    19: 'Practise: elastic laces, or shoes loosened before you start.',
    20: 'Practise: put your race belt on while you are already moving.',
    22: 'Practise: short quick steps for the first minute of the run.',
    23: 'Practise all three: quick shoes, belt on the move, short quick steps.'
  };

  // -------------------------------------------------------------------------
  // The 24 weeks
  // -------------------------------------------------------------------------
  const PHASES = [
    [1, 5, 'Base 1', 'Learn the strength moves, test FTP, easy running.'],
    [6, 9, 'Base 2', 'Longer rides, sweet spot on the bike, short pickups on the run. Heavy lifting starts.'],
    [10, 13, 'Build 1', 'Tempo running, threshold riding, first brick.'],
    [14, 17, 'Build 2', 'Ride reaches 90 minutes, run reaches 4.5 miles. Swimming starts.'],
    [18, 22, 'Peak', 'Full 1.5× distances in each sport, then a race rehearsal.'],
    [23, 23, 'Taper', 'Less volume, a little speed, fresh legs.'],
    [24, 24, 'Race week', 'Stay sharp, stay rested, race Sunday.']
  ];
  const phaseOf = w => PHASES.find(p => w >= p[0] && w <= p[1]);
  const NOTE = { 1: 'Kickoff week.', 12: 'First brick this week.', 16: 'Swimming starts this week.', 18: 'The long run hits 7.5 km.', 22: 'Race rehearsal Saturday.' };

  const SETS_TEXT = p => (p.optional ? (p.sets - 1) + ' to ' + p.sets + ' sets. The last set is optional. ' : p.sets === 1 ? '1 set. ' : p.sets + ' sets. ');

  function buildWeeks(workouts) {
    const wk = id => (workouts || []).find(w => w.id === id);
    const weeks = [];
    for (let w = 1; w <= WEEKS_N; w++) {
      const ref = w - 1;
      const days = [[], [], [], [], [], [], []];
      const id = (dow, tag) => 'w' + String(w).padStart(2, '0') + '-' + DOW[dow].toLowerCase() + '-' + tag;
      const add = (dow, s) => { s.id = id(dow, s.tag); s.week = w; s.dow = dow; delete s.tag; days[dow].push(s); };
      const bike = (dow, wid, extra) => {
        const def = wk(wid);
        add(dow, Object.assign({ tag: 'bike', type: 'bike', workoutId: wid, title: 'Bike: ' + (def ? def.name : wid), blurb: def ? def.desc : '' }, extra));
      };
      const run = (dow, spec, title, blurb, hips, tag) => add(dow, { tag: tag || 'run', type: 'run', spec, hips: !!hips, title, blurb });
      const strength = (dow, which, blurb) => add(dow, { tag: which === 'C' ? 'core' : 'str', type: 'strength', which, blurb,
        title: which === 'B' && hasShoulders(ref) ? 'Strength B · Hips, trunk, shoulders' : STRENGTH[which].name });
      const swim = (dow, which, blurb) => {
        const sight = which === 'A' && w >= 19;
        const sets = sight ? SWIMS[ref][which].concat([SIGHTING]) : SWIMS[ref][which];
        const extra = { sets };
        if (which === 'B' && w >= 22) extra.t1 = true;
        if (which === 'B' && w >= 21 && w <= 23) extra.openWater = true;
        if (sets.some(s => s[1] === 750)) extra.timed750 = true;
        add(dow, Object.assign({ tag: 'swim', type: 'swim', title: 'Swim: ' + swimYards(sets) + ' yards',
          blurb: (blurb ? blurb + ' ' : '') + (sight ? 'Includes a sighting drill. ' : '') + (extra.t1 ? 'Ends with a T1 (swim to bike) walk-through. ' : '') +
            'Take the iPad or a screenshot to the pool. Tick each set as you finish it.' }, extra));
      };
      const light = LIGHT.includes(ref) ? 'Light week. ' : '';
      const sp = setsFor(ref).sets;
      const blurbA = light + (ref === TAPER ? 'Taper: 2 sets of each lift at the same weights, no hops.'
        : ref < HEAVY_FROM ? 'Warm-up, then ' + sp + ' sets of each lift. Learn the positions before adding weight.'
        : 'Warm-up' + (ref >= 6 ? ', hops' : '') + ', then ' + sp + ' sets of heavy one-leg lifts with long rests.');
      const blurbB = light + (ref === TAPER ? 'Taper: 1 to 2 sets, one round for the shoulders.'
        : 'Warm-up, then hips and trunk.' + (hasShoulders(ref) ? ' A short shoulder block at the end gets you ready to swim.' : '') +
          ' Stop a set when your low back starts to take over.');

      if (ref === 0) {                                      // Kickoff: Fri, Sat, Sun only
        strength(4, 'A', 'Learn the moves. 1 set of each lift, light. A second set is optional.');
        bike(5, 'ramp', { blurb: 'Sets your FTP, so every later ride fits you.' });
        run(6, easyRun(20, 5.0), 'Run: 20 min easy', 'Easy running. You can talk in full sentences.', true);
      } else if (ref === 23) {                              // race week
        swim(0, 'A', '400 easy with 4 × 25 fast.');
        strength(0, 'A', 'Warm-up, then 1 easy set of split squats and calf raises. Last one before the race.');
        run(1, TUE[23][1], 'Run: ' + TUE[23][0], 'Short and relaxed, with four quick pickups to keep the legs awake.', true);
        bike(2, 'quick20');
        swim(3, 'B', 'Very easy. Open water if you can.');
        bike(5, 'spin20', { title: 'Shakeout: 15 min easy spin', blurb: 'Ride 15 easy minutes, then tap End and do the 5 minute jog below. Check tires and chain. Pick up your packet.' });
        run(5, easyRun(5, E[23]), 'Run: 5 min jog', 'Straight off the spin. Easy.', false, 'trun');
        add(6, { tag: 'race', type: 'race', title: 'RACE: Pigman Sprint', blurb: '500 m swim, 25 km bike, 5 km run. Pleasant Creek State Park, Palo. You are ready.' });
      } else {
        if (SWIMS[ref]) swim(0, 'A');
        strength(0, 'A', blurbA);
        const hard = TUE[ref][1].some(x => x[0] === 'h' || x[0] === 's' || x[0] === 'st');
        run(1, TUE[ref][1], 'Run: ' + TUE[ref][0], hard ? 'Warm up easy, then the faster pieces. The app tells you the treadmill speed for each one.' : 'Easy running. Conversation pace the whole way.', true);
        bike(2, BIKES[ref][0]);
        if (SWIMS[ref]) swim(3, 'B', ref === 21 ? '750 without stopping: that is the 1.5× swim.' : ref === 22 ? 'Open water if the lake is warm enough, with a buddy.' : '');
        strength(3, 'B', blurbB);
        const sat = wk(BIKES[ref][1]), br = BRICK[ref];
        const extra = { title: 'Long ride: ' + (sat ? sat.name : BIKES[ref][1]), blurb: (sat ? sat.desc : '') +
          (br ? ' Have your run shoes next to the bike: the brick run starts the moment you get off.' : '') };
        if (ref === 21) { extra.title = 'Race rehearsal ride'; extra.blurb = 'Ride your race numbers: 3 × 15 min at 90%, 90 minutes in all. Open Race plan to see the watts. Then the brick run.'; }
        bike(5, BIKES[ref][1], extra);
        // the race rehearsal brick: first 10 minutes at the race-plan (steady) speed, same 20 minutes in all
        if (br) run(5, ref === 21 ? [['s', 10, steadyBase(ref)], ['e', br[0] - 10, br[1]]] : easyRun(br[0], br[1]), 'Brick run: ' + br[0] + ' min off the bike',
          'Start within two minutes of finishing the ride. Short quick steps.' + (ref === 21 ? ' First 10 minutes at your race speed.' : '') +
          (PRACTICE[w] ? ' ' + PRACTICE[w] : ''), false, 'trun');
        strength(5, 'C', '2 rounds. Ten minutes while your legs are already tired, which is when the hips need to hold.');
        run(6, [{ kind: 'e', mi: LONG[ref], mph: E[ref] }], 'Long run: ' + LONG[ref] + ' mi',
          (ref === 17 ? 'First time at 4.7 mi (7.5 km): the 1.5× run. ' : '') + 'Easy the whole way. Pain that changes your stride: stop.', true);
      }
      const p = phaseOf(w);
      const focus = (LIGHT.includes(ref) ? 'Light week: this is when the fitness lands. Do not make it up with extra work.' : p[3]) + (NOTE[w] ? ' ' + NOTE[w] : '');
      weeks.push({ n: w, phase: p[2], focus, recovery: isRecovery(w), days });
    }
    return weeks;
  }
  // minutes of a run spec at the default pace
  const flatMin = spec => spec.reduce((a, it) => a + (Array.isArray(it) ? it[1] : Math.round(it.mi / it.mph * 60)), 0);

  // -------------------------------------------------------------------------
  // The plan that adapts. Pure: everything it needs is passed in. Dates are 'YYYY-MM-DD'.
  // -------------------------------------------------------------------------
  const isoOf = d => d.toISOString().slice(0, 10);                     // for the UTC-midnight dates of dateOf()
  const isoLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const idxOfIso = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - utc(START)) / DAY_MS);
  const isoOfIdx = i => isoOf(new Date(utc(START) + i * DAY_MS));
  const weekOfIso = iso => Math.max(1, Math.min(WEEKS_N, Math.floor(idxOfIso(iso) / 7) + 1));
  const tagOf = s => s.id.slice(s.id.lastIndexOf('-') + 1);
  const isBrick = s => s.type === 'run' && tagOf(s) === 'trun';
  // What kind of run: 'brick' | 'long' | 'intervals' | 'steady' | 'easy'
  function runType(s) {
    if (isBrick(s)) return 'brick';
    if (s.spec.some(x => !Array.isArray(x))) return 'long';
    if (s.spec.some(x => x[0] === 'h')) return 'intervals';
    return s.spec.some(x => x[0] === 's') ? 'steady' : 'easy';
  }

  // ---- how much a bike workout or session asks, only for comparing two of the same sport ----
  function bikeLoad(steps) {                       // seconds x fraction of FTP squared
    let sum = 0;
    for (const s of steps) {
      if (Array.isArray(s)) { const p = s[2] == null ? s[1] : (s[1] + s[2]) / 2; sum += s[0] * p * p; }
      else if (s.reps) sum += s.reps * bikeLoad(s.steps);
      else if (s.free) sum += s.free * 0.5 * 0.5;
      else if (s.ramptest) sum += 1200 * 0.8 * 0.8;
    }
    return sum;
  }
  const bikeTop = steps => steps.reduce((m, s) => Math.max(m, Array.isArray(s) ? Math.max(s[1], s[2] || 0) : s.reps ? bikeTop(s.steps) : s.ramptest ? 2 : s.free && s.grade >= 2 ? 1 : 0), 0);
  const runMiles = spec => spec.reduce((a, x) => a + (Array.isArray(x) ? x[1] * x[2] / 60 : x.mi), 0);
  function loadOfSession(s, workouts) {
    if (s.type === 'bike') { const d = (workouts || []).find(x => x.id === s.workoutId); return d ? bikeLoad(d.steps) : 0; }
    if (s.type === 'run') return runMiles(s.spec);
    if (s.type === 'strength') return secondsOf(strengthSteps(refOf(s), s.which, {}));
    return 0;
  }
  // Hard days: interval or steady runs, the long run, hard rides, the Saturday long ride, heavy Strength A, the race.
  function isHard(s, workouts) {
    if (s.type === 'race') return true;
    if (s.type === 'run') { const t = runType(s); return t === 'long' || t === 'intervals' || t === 'steady'; }
    if (s.type === 'strength') return s.which === 'A' && refOf(s) >= HEAVY_FROM && refOf(s) <= TAPER;
    if (s.type === 'bike') {
      if (s.dow === 5 && s.week >= 2 && s.week < WEEKS_N) return true;
      const d = (workouts || []).find(x => x.id === s.workoutId);
      return !!d && bikeTop(d.steps) >= 0.85;
    }
    return false;
  }

  // ---- missed and moved sessions. st = {moves: {id: date}, skipped: {id: true}, done: {id: ...}} ----
  const dateFor = (s, st) => (st.moves && st.moves[s.id]) || isoOf(dateOf(s.week, s.dow));
  const sessionsOn = (weeks, iso, st) => weeks.flatMap(w => w.days.flat()).filter(s => dateFor(s, st) === iso && !(st.skipped && st.skipped[s.id]));
  // Sessions dated earlier in this calendar week that are neither done nor skipped.
  function missed(weeks, todayIso, st) {
    const i = idxOfIso(todayIso);
    if (i < 0 || i >= WEEKS_N * 7) return [];
    const out = [];
    for (let k = i - (i % 7); k < i; k++) for (const s of sessionsOn(weeks, isoOfIdx(k), st)) if (!(st.done && st.done[s.id]) && s.type !== 'race') out.push(s);
    return out;
  }
  // The day to offer for a missed session: today; tomorrow if it is hard and today already has a hard one; else null.
  function offerDay(weeks, s, todayIso, st, workouts) {
    if (!isHard(s, workouts)) return todayIso;
    const i = idxOfIso(todayIso);
    for (let k = i; k <= i + 1 && k < WEEKS_N * 7; k++) {
      const iso = isoOfIdx(k);
      if (!sessionsOn(weeks, iso, st).some(x => x.id !== s.id && isHard(x, workouts))) return iso;
    }
    return null;
  }

  // ---- time away ----
  const FIRST_DAY = '2027-01-01';
  /* days = days since the last completed session, week = this app week, lastWeek = the week of that session.
   * null under 7 days. Otherwise {days, kind: 'repeat' | 'back' | 'note', remap: {week: sourceWeek}, src}.
   * 7-13 days: this week repeats the load of the week you last trained. 14+: this week goes back at least two
   * weeks, then the gap closes over the next two. From app week 22 there is no remap. Taper and race week never move. */
  function timeAway(days, week, lastWeek) {
    if (!(days >= 7)) return null;
    const out = { days, kind: 'note', remap: {}, src: null };
    if (week >= 22) return out;
    if (days < 14) {
      const src = Math.max(2, Math.min(lastWeek, week - 1));
      if (src < week) { out.remap[week] = src; out.kind = 'repeat'; out.src = src; }
      return out;
    }
    const src = Math.max(2, Math.min(week - 2, lastWeek)), lag = week - src;
    if (lag <= 0) return out;
    [lag, Math.round(2 * lag / 3), Math.round(lag / 3)].forEach((back, k) => { if (back > 0 && week + k <= 22) out.remap[week + k] = week + k - back; });
    out.kind = 'back'; out.src = src;
    return out;
  }

  // ---- the easy pace gate ----
  const STEP_WEEKS = E.map((v, ref) => (ref && v > E[ref - 1] ? ref + 1 : 0)).filter(Boolean);     // app weeks 6, 10, 14, 18
  const stepsAt = ref => STEP_WEEKS.filter(w => w <= ref + 1).length;
  const gateStart = () => ({ upto: 0, released: 0, lag: 0, held: false, log: [] });
  // input = {feels: feel of the last two runs, drift: last long run's drift or null}; held = this step already waited once
  function gateDecide(input, held) {
    const d = input.drift == null || !isFinite(input.drift) ? null : input.drift;
    if ((input.feels || []).slice(-2).includes('hard')) return { step: false, code: 'hard', drift: d };
    if (d != null && d > 7) return { step: false, code: 'drift', drift: d };
    if (d == null) return { step: true, code: 'nodata', drift: d };
    if (d <= 5) return { step: true, code: 'ok', drift: d };
    return held ? { step: true, code: 'waited', drift: d } : { step: false, code: 'mid', drift: d };
  }
  function gateInput(runs, beforeIso) {
    const past = (runs || []).filter(r => r.day < beforeIso).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.startedAt || 0) - (b.startedAt || 0)));
    const long = past.filter(r => r.runType === 'long').pop();
    return { feels: past.slice(-2).map(r => r.feel || null), drift: long && long.drift != null ? long.drift : null };
  }
  // Decide every week not yet decided, up to `week`. At most one step a week; each hold pushes later steps a week.
  function gateAdvance(state, week, runs) {
    const g = Object.assign(gateStart(), state, { log: ((state && state.log) || []).slice() });
    for (let w = g.upto + 1; w <= week; w++) {
      if (g.released < STEP_WEEKS.length && w >= STEP_WEEKS[g.released] + g.lag) {
        const d = gateDecide(gateInput(runs, isoOf(dateOf(w, 0))), g.held);
        if (d.step) { g.released++; g.held = false; } else { g.lag++; g.held = true; }
        g.log.push({ week: w, step: d.step, code: d.code, drift: d.drift });
      }
      g.upto = w;
    }
    return g;
  }
  // Steps in force in a week: those released, plus (looking ahead) the ones due by then.
  function gateSteps(g, week) {
    if (!g) return stepsAt(week - 1);
    let n = g.released;
    while (week > g.upto && n < STEP_WEEKS.length && STEP_WEEKS[n] + g.lag <= week) n++;
    return n;
  }
  // mph to take off a run whose speeds were written for reference week `ref`, shown in app week `week`
  const gateOffset = (g, week, ref) => round1(Math.max(0, stepsAt(ref) - gateSteps(g, week)) * 0.2);
  // The person moved the easy pace by hand: every hold is cleared.
  function gateOverride(g, week) {
    const out = gateAdvance(g, week, []);
    out.released = stepsAt(week - 1); out.lag = 0; out.held = false; out.log = out.log.filter(x => x.week !== week);
    return out;
  }
  const easyPace = (g, week, srcRef, easyMph) => round1(E[srcRef] - gateOffset(g, week, srcRef) + (easyMph - BASE_EASY));
  // One plain sentence for a gate decision. pace = the easy pace that week.
  function gateText(entry, pace) {
    const p = pace.toFixed(1), d = entry.drift == null ? '' : Math.round(entry.drift * 10) / 10 + '%';
    if (entry.code === 'hard') return 'Easy pace stays at ' + p + ' this week: one of your last two runs felt Hard.';
    if (entry.code === 'drift') return 'Easy pace stays at ' + p + ' this week: your last long run’s heart rate drifted ' + d + '.';
    if (entry.code === 'mid') return 'Easy pace stays at ' + p + ' for one more week: your last long run’s heart rate drifted ' + d + '.';
    if (entry.code === 'ok') return 'Easy pace goes up to ' + p + ' this week: no recent run felt Hard and your long run’s heart rate drifted ' + d + '.';
    if (entry.code === 'waited') return 'Easy pace goes up to ' + p + ' this week: it waited a week, and no recent run felt Hard.';
    return 'Easy pace goes up to ' + p + ' this week: no recent run felt Hard and there is no long run heart rate to check.';
  }
  // The speed (for easy pace 5.0) of the latest 20 to 25 minute steady run at or before a reference week.
  function steadyBase(ref) {
    let mph = null;
    for (let r = 1; r <= ref && r < TUE.length; r++) for (const x of TUE[r][1]) if (x[0] === 's' && x[1] >= 20) mph = x[2];
    return mph == null ? 6.2 : mph;                      // before the first steady run: that first run's speed
  }
  const steadyMph = (g, week, easyMph) => { const ref = week - 1; return round1(steadyBase(ref) - gateOffset(g, week, ref) + (easyMph - BASE_EASY)); };

  // ---- the weeks as they stand: time-away remap, pace holds, open-water choice ----
  const copyOf = (cur, src) => {
    const out = Object.assign({}, src, { id: cur.id, week: cur.week, dow: cur.dow, ref: src.week - 1, easedFrom: src.week });
    out.blurb = 'Easing back in: this is week ' + src.week + '’s session. ' + src.blurb;
    return out;
  };
  function easedSession(base, cur, srcWeek, workouts) {
    if (cur.week === 22 && cur.dow === 5 && (cur.type === 'bike' || isBrick(cur))) return cur;      // the race rehearsal stays
    for (let w = srcWeek; w >= 2 && w >= srcWeek - 1; w--) {
      const src = base[w - 1].days[cur.dow].find(s => s.type === cur.type && tagOf(s) === tagOf(cur));
      if (isBrick(cur)) {                                // never longer or faster than this week's brick
        const mins = Math.min(flatMin(cur.spec), src ? flatMin(src.spec) : 10);
        const mph = Math.min(E[w - 1], src ? src.spec[0][2] : E[w - 1]);
        return Object.assign({}, cur, { spec: easyRun(mins, mph), ref: w - 1, easedFrom: w, title: 'Brick run: ' + mins + ' min off the bike',
          blurb: 'Easing back in: a shorter, gentler brick. Start within two minutes of finishing the ride.' });
      }
      if (!src || (src.type === 'bike' && src.workoutId === 'ramp')) continue;
      return loadOfSession(src, workouts) <= loadOfSession(cur, workouts) ? copyOf(cur, src) : cur;
    }
    return cur;
  }
  // o = {remap, gate, openWater: {id: true}, workouts}
  function adapt(base, o) {
    const remap = (o && o.remap) || {};
    return base.map(w => Object.assign({}, w, { days: w.days.map(list => list.map(cur => {
      let s = cur;
      const src = remap[w.n];
      if (src && src < w.n && w.n <= 22 && (s.type === 'run' || s.type === 'bike' || s.type === 'strength')) s = easedSession(base, s, src, o.workouts);
      if (s.type === 'run') { const off = o && o.gate ? gateOffset(o.gate, w.n, refOf(s)) : 0; if (off) s = Object.assign({}, s, { off }); }
      if (s.openWater && o && o.openWater && o.openWater[s.id]) s = Object.assign({}, s, { open: true });
      return s;
    })) }));
  }

  // -------------------------------------------------------------------------
  // Calendar file (.ics): one all-day event per training day.
  // -------------------------------------------------------------------------
  function ics(weeks, minsOf) {
    const z = n => String(n).padStart(2, '0');
    const ymd = d => d.getUTCFullYear() + z(d.getUTCMonth() + 1) + z(d.getUTCDate());
    const escT = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const fold = line => { const out = []; while (line.length > 73) { out.push(line.slice(0, 73)); line = ' ' + line.slice(73); } out.push(line); return out.join('\r\n'); };
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ERG//Pigman plan//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Pigman training'];
    for (const w of weeks) w.days.forEach((list, dow) => {
      if (!list.length) return;
      const d = dateOf(w.n, dow), next = new Date(d.getTime() + DAY_MS);
      const mins = list.reduce((a, s) => a + (minsOf ? minsOf(s) : 0), 0);
      L.push('BEGIN:VEVENT', 'UID:erg-' + ymd(d) + '@lytridr', 'DTSTAMP:20270101T000000Z', 'DTSTART;VALUE=DATE:' + ymd(d), 'DTEND;VALUE=DATE:' + ymd(next),
        fold('SUMMARY:' + escT('Tri W' + w.n + ': ' + list.map(s => s.title).join(' + ') + (mins ? ' (' + mins + ' min)' : ''))),
        fold('DESCRIPTION:' + escT(list.map(s => s.title + '\n' + s.blurb).join('\n\n') + '\n\nOpen ERG and tap Start: ' + APP_URL)),
        'TRANSP:TRANSPARENT', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  const PLAN = { START, RACE, WEEKS_N, DOW, NOTCHES, EX, KIND, STRENGTH, SWIMS, E, TUE, LONG, BRICK, BIKES, LIGHT, PHASES, HIP_RESET, HEAVY_NOTE, routine, hasShoulders, loadOf, weightOf, BASE_EASY, APP_URL,
    dayIndex, where, dateOf, daysToRace, nudge, shifted, setsFor, guided, minutesOf, secondsOf, blocks, equipment, buildWeeks, phaseOf, isRecovery, swimYards, flatMin, ics,
    FIRST_DAY, STEP_WEEKS, isoOf, isoLocal, idxOfIso, isoOfIdx, weekOfIso, refOf, runType, isBrick, isHard, dateFor, sessionsOn, missed, offerDay, timeAway,
    gateStart, gateDecide, gateInput, gateAdvance, gateSteps, gateOffset, gateOverride, gateText, easyPace, steadyBase, steadyMph, adapt };
  root.PLAN = PLAN;
  if (typeof module !== 'undefined' && module.exports) module.exports = PLAN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
