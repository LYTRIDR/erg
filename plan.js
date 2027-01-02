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
  function nudge(w, dir) {
    let i = 0;
    for (let k = 0; k < NOTCHES.length; k++) if (Math.abs(NOTCHES[k] - w) < Math.abs(NOTCHES[i] - w)) i = k;
    return NOTCHES[Math.min(NOTCHES.length - 1, Math.max(0, i + dir))];
  }

  // load: db1 = one dumbbell, db2 = one in each hand, bw = bodyweight, band = resistance band
  const EX = {
    bridge: { name: 'Glute Bridge', load: 'band', cues: [
      'Band just above the knees. Push your knees out against it.',
      'Squeeze your glutes and lift until hips are in line with knees and shoulders.',
      'Hold one second at the top.'] },
    slbridge: { name: 'Single-Leg Glute Bridge', load: 'bw', side: true, cues: [
      'One leg at a time: one foot on the floor, the other leg held up.',
      'Squeeze the glute and lift until your hips are in line with your knee and shoulders.',
      'Hold one second at the top. Keep your hips level.'] },
    clamshell: { name: 'Clamshell', load: 'band', side: true, cues: [
      'Lie on your side, knees bent, band above the knees, feet together.',
      'Open the top knee without letting your hips roll back.',
      'Move slower before you move to a heavier band.'] },
    bandwalk: { name: 'Lateral Band Walk', load: 'band', side: true, unit: 'steps each way', cues: [
      'Band above the knees, or at the ankles to make it harder.',
      'Sit back a little, toes forward. Step sideways and keep tension on the band the whole time.',
      'Do not let the trailing foot snap in.'] },
    goblet: { name: 'Goblet Squat', load: 'db1', start: 20, cues: [
      'Hold one dumbbell upright against your chest.',
      'Sit down between your heels, chest tall, knees tracking over your toes.',
      'Drive up through the whole foot. Add weight when 10 feels easy.'] },
    rdl: { name: 'Romanian Deadlift', load: 'db2', start: 15, cues: [
      'Dumbbells in front of your thighs, knees soft.',
      'Push your hips straight back and slide the weights down your legs. Flat back.',
      'Stop at mid-shin, then stand by driving your hips forward.'] },
    slrdl: { name: 'Single-Leg Romanian Deadlift', load: 'db1', start: 10, side: true, cues: [
      'One dumbbell. Stand on one leg, knee soft.',
      'Push your hips back as the free leg reaches behind you. Flat back, hips square.',
      'Stop around mid-shin, then stand by driving your hips forward.'] },
    lunge: { name: 'Reverse Lunge', load: 'db2', start: 10, side: true, cues: [
      'Dumbbells at your sides. Step one foot back.',
      'Lower until the back knee is just off the floor. Front shin stays near vertical.',
      'Push through the front heel to stand. This one carries over most to the run.'] },
    legraise: { name: 'Side-Lying Leg Raise', load: 'band', side: true, cues: [
      'Band around the ankles. Lie on your side with legs straight.',
      'Lift the top leg up and slightly back, toes pointing forward, not up.',
      'You should feel it at the back of the hip, not the front.'] },
    calf: { name: 'Calf Raise', load: 'db2', start: 15, cues: [
      'Dumbbells at your sides.',
      'Rise onto the balls of your feet and pause.',
      'Lower over three seconds.'] },
    slcalf: { name: 'Single-Leg Calf Raise', load: 'db1', start: 15, side: true, cues: [
      'One leg at a time, a dumbbell in one hand, the other hand holding something for balance.',
      'Rise onto the ball of your foot and pause.',
      'Lower over three seconds.'] },
    deadbug: { name: 'Dead Bug', load: 'bw', side: true, cues: [
      'On your back, arms up, knees over hips. Press your low back into the floor.',
      'Lower one arm and the opposite leg slowly, then return.',
      'If your back arches, shorten the reach.'] },
    birddog: { name: 'Bird Dog', load: 'bw', side: true, cues: [
      'Hands under shoulders, knees under hips.',
      'Reach one arm forward and the opposite leg back until both are level. Hold two seconds.',
      'Hips stay square to the floor. Imagine a cup of water on your low back.'] },
    plank: { name: 'Front Plank', load: 'bw', hold: true, cues: [
      'Elbows under shoulders, body in one line from head to heels.',
      'Squeeze your glutes and pull your elbows toward your toes.'] },
    sideplank: { name: 'Side Plank', load: 'bw', hold: true, side: true, cues: [
      'Elbow under shoulder, feet stacked.',
      'Lift your hips until your body is straight. Top hip stacked over the bottom one.'] },
    pallof: { name: 'Pallof Press', load: 'band', side: true, cues: [
      'Anchor a band at chest height to a door or post. Stand side-on to it, hands at your chest.',
      'Press straight out and hold two seconds. The band tries to turn you. Do not let it.',
      'Step farther from the anchor to make it harder.'] },
    carry: { name: 'Suitcase Carry', load: 'db1', start: 35, unit: 'steps', cues: [
      'One heavy dumbbell in one hand. Switch hands each carry.',
      'Walk tall without leaning toward or away from the weight. Shoulders level.',
      'Go heavy. This is the one to load.'] },
    march: { name: 'Banded March', load: 'band', side: true, cues: [
      'Loop a band around both feet. Stand tall. Hold a wall if balance is the limit.',
      'Drive one knee up to hip height against the band.',
      'Lower slowly. The standing hip stays level.'] }
  };

  // Reference week 0 is the Kickoff week (app week 1); reference week n is app week n + 1.
  const LIGHT = [4, 8, 12, 16, 20];
  const PROGRESS_FROM = 9;                          // single-leg progressions
  const STRENGTH = {
    A: { name: 'Strength A · Hips', circuit: 3, moves: ['bridge', 'clamshell', 'bandwalk', 'goblet', 'rdl', 'lunge', 'legraise', 'calf'] },
    B: { name: 'Strength B · Core', moves: ['deadbug', 'birddog', 'plank', 'sideplank', 'pallof', 'carry', 'march'] },
    C: { name: 'Core 10', moves: ['deadbug', 'sideplank', 'birddog', 'bridge'] }
  };
  const PROGRESSION = { bridge: 'slbridge', rdl: 'slrdl', calf: 'slcalf' };
  const REPS = { bridge: 15, slbridge: 8, clamshell: 15, bandwalk: 12, goblet: 10, rdl: 10, slrdl: 8, lunge: 8, legraise: 12, calf: 15, slcalf: 15,
    deadbug: 8, birddog: 8, pallof: 10, carry: 30, march: 10 };
  const plankSec = ref => (ref <= 4 ? 30 : ref <= 8 ? 45 : ref < 12 ? 50 : 60);
  const sidePlankSec = ref => (ref <= 4 ? 20 : 30);
  // {sets, optional}: optional = the last set may be skipped ("1 to 2", "2 to 3").
  function setsFor(ref) {
    if (ref === 0) return { sets: 2, optional: true };
    if (ref === 23) return { sets: 1, optional: false };
    if (LIGHT.includes(ref) || ref <= 4 || ref === 22) return { sets: 2, optional: false };
    return { sets: 3, optional: ref >= 17 };
  }
  const isRecovery = w => LIGHT.includes(w - 1);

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
    ['vo2_5x3', 'end90'], ['ss3x8', 'trisprint']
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
  const PER_REP = 3, STEPS_SEC = 40, MIN_WORK = 20;
  const REST_SET = 20, REST_SET_DB = 45, REST_CHANGE = 30, GET_READY = 10;
  const isDb = load => load === 'db1' || load === 'db2';
  function equipment(id, weights) {
    const ex = EX[id], w = (weights && weights[id] && weights[id].w) || ex.start;
    return ex.load === 'db1' ? 'one dumbbell, ' + w + ' pounds' : ex.load === 'db2' ? 'two dumbbells, ' + w + ' pounds each' : ex.load === 'band' ? 'resistance band' : 'no equipment';
  }

  // Every step is timed. `block` names the exercise a step belongs to (a rest before a new exercise
  // belongs to that new one), so per-exercise times add up to the session total.
  function strengthSteps(ref, which, weights) {
    const def = STRENGTH[which], out = [], core10 = which === 'C';
    const plan = core10 ? { sets: 2, optional: false } : setsFor(ref);
    const moves = def.moves.map(id => (!core10 && ref >= PROGRESS_FROM && PROGRESSION[id]) || id);
    const setsOf = id => (id === 'carry' ? 4 : plan.sets);
    const holdSec = id => (core10 ? 30 : id === 'plank' ? plankSec(ref) : sidePlankSec(ref));
    const repText = id => {
      const ex = EX[id];
      if (ex.hold) return holdSec(id) + ' s' + (ex.side ? ' each side' : '');
      return id === 'carry' ? REPS.carry + ' steps' : REPS[id] + (ex.unit ? ' ' + ex.unit : ex.side ? ' each side' : '');
    };
    const cuesFor = id => (id === 'plank' && ref >= 12 ? EX.plank.cues.concat('Sixty seconds now.') : EX[id].cues);
    // work time for one set, and what is said part way through it
    function work(id) {
      const ex = EX[id], marks = [];
      if (ex.hold) {
        const sec = holdSec(id), sides = ex.side ? 2 : 1, dur = Math.max(MIN_WORK, sec * sides);
        for (let k = 0; k < sides; k++) {
          if (k) marks.push({ at: sec * k, say: 'Switch sides.' });
          if (id === 'sideplank' && ref >= PROGRESS_FROM) marks.push({ at: sec * (k + 1) - 10, say: 'Lift the top leg.' });
        }
        if (sides === 1) marks.push({ at: Math.round(dur / 2), say: 'Halfway.' });
        return { dur, marks };
      }
      const walk = id === 'carry' || id === 'bandwalk';
      const dur = Math.max(MIN_WORK, walk ? STEPS_SEC : REPS[id] * PER_REP * (ex.side ? 2 : 1));
      marks.push({ at: Math.round(dur / 2), say: ex.side && id !== 'carry' ? 'Switch sides.' : 'Halfway.' });
      return { dur, marks };
    }

    const order = [];                                       // [exercise, set number]
    if (core10) for (let n = 1; n <= 2; n++) for (const id of moves) order.push([id, n]);
    else for (const id of moves) for (let n = 1; n <= setsOf(id); n++) order.push([id, n]);

    if (which === 'B') WARMUP.forEach((w, k) => out.push({ t: 'timed', block: 'wu-' + w.fig, fig: w.fig, title: w.title, head: 'WARM-UP', tone: 'easy', dur: w.dur,
      setNo: 1, sets: 1, reps: w.dur + ' s', dose: w.dur + ' s', load: 'bw', cues: [w.sub], marks: [], say: 'Warm up. ' + w.title + '. ' + w.sub }));

    let prev = null;
    order.forEach(([id, n]) => {
      const ex = EX[id], sets = core10 ? 2 : setsOf(id), optional = plan.optional && id !== 'carry' && n === sets && sets > 1;
      const dose = sets + ' × ' + repText(id), cues = cuesFor(id), changed = prev !== id;
      const common = { t: 'timed', block: id, ex: id, fig: id, title: ex.name, setNo: n, sets, optional, reps: repText(id), dose, load: ex.load, cues };
      const next = ex.name + ', ' + equipment(id, weights);
      if (!prev && !out.length) out.push(Object.assign({}, common, { head: 'GET READY', tone: 'rest', rest: true, dur: GET_READY, marks: [], optional: false, say: 'Get ready. ' + next + '.' }));
      else {
        const dur = changed ? REST_CHANGE : isDb(ex.load) ? REST_SET_DB : REST_SET;
        out.push(Object.assign({}, common, { head: 'REST', tone: 'rest', rest: true, dur, marks: [],
          say: 'Rest. Next: ' + (changed ? next : 'set ' + n + ' of ' + sets) + '.' }));
      }
      const w = work(id);
      const intro = n === 1 ? ex.name + '. ' + sets + ' sets of ' + repText(id).replace(/ s\b/, ' seconds') + '. ' + cues[0] : ex.name + ', set ' + n + '. Go.';
      out.push(Object.assign({}, common, { head: ex.hold ? 'HOLD' : 'WORK', tone: 'work', dur: w.dur, marks: w.marks, say: intro }));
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
    if (session.type === 'run') return runSteps(session.spec, easy, { hips: session.hips });
    if (session.type === 'strength') return strengthSteps(session.week - 1, session.which, prefs && prefs.weights);
    if (session.type === 'swim') return swimSteps(session.sets);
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

  // -------------------------------------------------------------------------
  // The 24 weeks
  // -------------------------------------------------------------------------
  const PHASES = [
    [1, 5, 'Base 1', 'Learn the strength moves, test FTP, easy running.'],
    [6, 9, 'Base 2', 'Longer rides, sweet spot on the bike, short pickups on the run.'],
    [10, 13, 'Build 1', 'Tempo running, threshold riding, first brick. Single-leg strength.'],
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
      const strength = (dow, which, blurb) => add(dow, { tag: which === 'C' ? 'core' : 'str', type: 'strength', which, title: STRENGTH[which].name, blurb });
      const swim = (dow, which, blurb) => {
        const sets = SWIMS[ref][which];
        add(dow, { tag: 'swim', type: 'swim', sets, title: 'Swim: ' + swimYards(sets) + ' yards',
          blurb: (blurb ? blurb + ' ' : '') + 'Take the iPad or a screenshot to the pool. Tick each set as you finish it.' });
      };
      const light = LIGHT.includes(ref) ? 'Light week. ' : '';
      const blurbA = light + SETS_TEXT(setsFor(ref)) + 'The first three moves warm you up, then the loaded moves.' + (ref >= PROGRESS_FROM ? ' Single-leg progressions are in.' : ' About 30 minutes.');
      const blurbB = light + SETS_TEXT(setsFor(ref)) + 'Slow and controlled beats more reps. Stop a set when your low back starts to take over.';

      if (ref === 0) {                                      // Kickoff: Fri, Sat, Sun only
        strength(4, 'A', 'Learn the moves. 1 to 2 sets, light. The second set is optional.');
        bike(5, 'ramp', { blurb: 'Sets your FTP, so every later ride fits you.' });
        run(6, easyRun(20, 5.0), 'Run: 20 min easy', 'Easy running. You can talk in full sentences.', true);
      } else if (ref === 23) {                              // race week
        swim(0, 'A', '400 easy with 4 × 25 fast.');
        strength(0, 'A', '1 set, light. Last one before the race.');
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
        if (ref === 21) { extra.title = 'Race rehearsal ride: 37.5 km'; extra.blurb = 'The 1.5× ride: 37.5 km (23.3 mi). Ride Endurance 90, or go outside if the roads are dry. Then the brick run.'; }
        bike(5, BIKES[ref][1], extra);
        if (br) run(5, easyRun(br[0], br[1]), 'Brick run: ' + br[0] + ' min off the bike',
          'Start within two minutes of finishing the ride. Short quick steps.' + (ref === 21 ? ' Practice the shoe change.' : ''), false, 'trun');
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

  const PLAN = { START, RACE, WEEKS_N, DOW, NOTCHES, EX, KIND, STRENGTH, SWIMS, E, TUE, LONG, BRICK, BIKES, LIGHT, PHASES, HIP_RESET, BASE_EASY, APP_URL,
    dayIndex, where, dateOf, daysToRace, nudge, shifted, setsFor, guided, minutesOf, secondsOf, blocks, equipment, buildWeeks, phaseOf, isRecovery, swimYards, flatMin, ics };
  root.PLAN = PLAN;
  if (typeof module !== 'undefined' && module.exports) module.exports = PLAN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
