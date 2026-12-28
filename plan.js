/* ERG training plan: 24 weeks to the Pigman sprint triathlon (Sunday June 13, 2027).
 * Pure data and logic, no DOM. Exposed as globalThis.PLAN (browser) and module.exports (Node tests).
 *
 * The plan is tied to the calendar: week 1 starts Monday Dec 28, 2026 and week 24 ends on race day.
 * Weeks 1-8 are bike + run + strength. Swimming starts in week 9. Every fourth week is lighter.
 *
 * A session is one of:
 *   bike      runs an ERG workout from workouts.js (workoutId)
 *   run       treadmill run, timed blocks with a suggested speed for each
 *   strength  dumbbell + band session, set by set, with rest timers
 *   swim      pool session, a checklist of sets
 *   race      race-day checklist
 * guided(session, prefs) turns any non-bike session into the flat step list the player walks through:
 *   {t:'timed', dur, head, title, sub, tone, mph, say}   counts down and moves on by itself
 *   {t:'set', ex, title, setNo, sets, reps, cues, load}  you tap "Set done"
 *   {t:'felt', ex, title}                                easy / right / hard, sets next time's weight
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
    goblet: { name: 'Goblet Squat', load: 'db1', start: 20, cues: [
      'Hold one dumbbell upright against your chest, feet a bit wider than your hips.',
      'Sit down between your heels, chest tall, knees tracking over your toes.',
      'Go as low as you can with heels flat, then stand up hard.'] },
    rdl: { name: 'Romanian Deadlift', load: 'db2', start: 15, cues: [
      'Dumbbells in front of your thighs, knees soft.',
      'Push your hips straight back and slide the weights down your legs. Back flat.',
      'Stop at mid-shin or when your hamstrings pull tight, then squeeze your glutes to stand.'] },
    row: { name: 'One-Arm Row', load: 'db1', start: 20, side: true, cues: [
      'One hand and the same-side knee on a chair or couch, back flat like a table.',
      'Pull the dumbbell to your hip, elbow close to your ribs.',
      'Pause at the top, lower slowly. This is your swim pull.'] },
    press: { name: 'Floor Press', load: 'db2', start: 15, cues: [
      'Lie on your back, knees bent, a dumbbell in each hand, elbows on the floor at 45 degrees.',
      'Press straight up until your arms are long.',
      'Lower until your upper arms touch the floor. Pause. Repeat.'] },
    bridge: { name: 'Glute Bridge', load: 'bw', cues: [
      'On your back, knees bent, heels close to your hips.',
      'Tuck your tailbone, then lift your hips by squeezing your glutes.',
      'Hold two seconds at the top. You should feel glutes, not low back.'] },
    slbridge: { name: 'Single-Leg Glute Bridge', load: 'bw', side: true, cues: [
      'Same as the bridge, with one knee hugged toward your chest.',
      'Drive through the heel on the floor and keep your hips level.',
      'Two-second hold at the top. Opens the front of the hip while the glute works.'] },
    deadbug: { name: 'Dead Bug', load: 'bw', side: true, cues: [
      'On your back, arms straight up, hips and knees at 90 degrees.',
      'Press your low back into the floor and keep it there.',
      'Slowly reach one arm and the opposite leg long, return, switch.'] },
    calf: { name: 'Calf Raise', load: 'bw', cues: [
      'Both feet, on the edge of a step if you have one. A hand on the wall for balance.',
      'Up for one second, hold one, down for three.',
      'The slow lowering is what rebuilds the Achilles.'] },
    slcalf: { name: 'Single-Leg Calf Raise', load: 'bw', side: true, cues: [
      'One foot, hand on the wall for balance.',
      'Up for one second, hold one, down for three.',
      'Hold a dumbbell in the same-side hand once 12 clean reps is easy.'] },
    lunge: { name: 'Reverse Lunge', load: 'db2', start: 10, side: true, cues: [
      'Dumbbells at your sides. Step one foot straight back.',
      'Drop the back knee toward the floor, front shin close to vertical, torso tall.',
      'Push through the front heel to stand. All reps on one side, then switch.'] },
    slrdl: { name: 'Single-Leg RDL', load: 'db1', start: 10, side: true, cues: [
      'Dumbbell in one hand, stand on the opposite leg, other hand on a wall.',
      'Hinge forward as the free leg reaches straight back. Hips stay square to the floor.',
      'Go until your hamstring pulls tight, then stand up by squeezing the glute.'] },
    ohp: { name: 'Overhead Press', load: 'db2', start: 12.5, cues: [
      'Standing, dumbbells at your shoulders, palms facing in.',
      'Squeeze glutes and ribs down so your back does not arch.',
      'Press straight up until your arms are by your ears. Lower with control.'] },
    pullapart: { name: 'Band Pull-Apart', load: 'band', cues: [
      'Hold the band at chest height, arms straight, hands shoulder-width.',
      'Pull your hands apart until the band touches your chest.',
      'Squeeze your shoulder blades together, return slowly. Shoulders stay down.'] },
    march: { name: 'Banded March', load: 'band', side: true, cues: [
      'Loop a band around both feet. Stand tall with a hand on the wall, or lie on your back.',
      'Drive one knee up to hip height against the band. Hold two seconds.',
      'Lower slowly. This strengthens the hip flexor so it stops tightening up at mile three.'] },
    sidesteps: { name: 'Banded Side Steps', load: 'band', side: true, cues: [
      'Band around your ankles or just above your knees. Quarter squat.',
      'Step sideways, keeping tension in the band and your toes pointing forward.',
      'Do all the steps one way, then come back.'] },
    soleus: { name: 'Bent-Knee Calf Raise', load: 'bw', cues: [
      'Both feet, knees bent about 30 degrees and held there. Hand on the wall.',
      'Rise onto the balls of your feet without straightening your knees.',
      'Up one, hold one, down three. This is the deep calf that carries your run.'] },
    pogo: { name: 'Pogo Hops', load: 'bw', cues: [
      'Small, quick hops on both feet, like skipping rope without the rope.',
      'Knees almost straight. Bounce off the balls of your feet.',
      'Quiet and springy. Stop if anything in the calf or Achilles complains.'] },
    plank: { name: 'Plank', load: 'bw', hold: true, cues: [
      'Forearms and toes. Straight line from head to heels.',
      'Squeeze glutes, pull ribs down. Breathe.'] },
    sideplank: { name: 'Side Plank', load: 'bw', hold: true, side: true, cues: [
      'Forearm under your shoulder, feet stacked, or bottom knee down to make it easier.',
      'Lift your hips into a straight line and hold. Breathe.'] }
  };

  // [exercise, sets, reps (or seconds for a hold), rest seconds]
  const STRENGTH = {
    1: { name: 'Learn the moves', rest: 45, note: 'Light weights, clean reps. Every set should end with three or four reps left in the tank.',
      A: [['goblet', 2, 10], ['rdl', 2, 10], ['row', 2, 10], ['press', 2, 10], ['bridge', 2, 12], ['deadbug', 2, 8], ['calf', 2, 15]],
      B: [['lunge', 2, 8], ['slrdl', 2, 8], ['ohp', 2, 10], ['pullapart', 2, 15], ['march', 2, 10], ['sideplank', 2, 20], ['soleus', 2, 15]] },
    2: { name: 'Build', rest: 60, note: 'Three sets now. The last two reps of each set should be work, but never ugly.',
      A: [['goblet', 3, 10], ['rdl', 3, 10], ['row', 3, 10], ['press', 3, 10], ['slbridge', 3, 8], ['deadbug', 2, 10], ['slcalf', 3, 10]],
      B: [['lunge', 3, 8], ['slrdl', 3, 8], ['ohp', 3, 10], ['pullapart', 3, 15], ['march', 3, 10], ['sideplank', 2, 30], ['sidesteps', 2, 12], ['soleus', 3, 15]] },
    3: { name: 'Get strong', rest: 75, note: 'Fewer reps, heavier weights. Move up a notch whenever a weight feels easy.',
      A: [['goblet', 3, 8], ['rdl', 3, 8], ['row', 3, 8], ['press', 3, 8], ['slbridge', 2, 10], ['plank', 2, 40], ['slcalf', 3, 12]],
      B: [['lunge', 3, 8], ['slrdl', 3, 8], ['ohp', 2, 8], ['pullapart', 2, 15], ['march', 2, 12], ['sideplank', 2, 30], ['soleus', 2, 15]] },
    4: { name: 'Keep it', rest: 75, note: 'One session a week. Heavy but short: the goal is to keep the strength without tired legs.',
      A: [['pogo', 2, 20], ['goblet', 2, 6], ['rdl', 2, 6], ['lunge', 2, 6], ['row', 2, 8], ['pullapart', 2, 15], ['march', 2, 12], ['sideplank', 2, 30], ['slcalf', 2, 12]] }
  };
  const strengthPhase = w => (w <= 4 ? 1 : w <= 8 ? 2 : w <= 16 ? 3 : 4);
  const isRecovery = w => w === 4 || w === 8 || w === 12 || w === 16;

  // -------------------------------------------------------------------------
  // Runs (treadmill). Minutes per block: w walk, e easy, s steady, t tempo, h hard.
  // {x: n, of: [...]} repeats. 'strides' adds four short fast pickups.
  // -------------------------------------------------------------------------
  const KIND = {
    w: { head: 'WALK', title: 'Walk', tone: 'rest', feel: 'Brisk walk.', add: null },
    e: { head: 'EASY RUN', title: 'Run easy', tone: 'easy', feel: 'You can talk in full sentences.', add: 0 },
    s: { head: 'STEADY', title: 'Run steady', tone: 'work', feel: 'Short sentences only.', add: 0.4 },
    t: { head: 'TEMPO', title: 'Tempo', tone: 'work', feel: 'A few words at a time. Hard but under control.', add: 0.8 },
    h: { head: 'HARD', title: 'Hard', tone: 'hard', feel: '5k race effort. One word at a time.', add: 1.2 },
    st: { head: 'STRIDE', title: 'Stride', tone: 'hard', feel: 'Fast and smooth, not a sprint.', add: 1.8 }
  };
  const WALK_MPH = 3.5;
  function speedFor(kind, easyMph) {
    const k = KIND[kind];
    if (!k || k.add == null) return WALK_MPH;
    return Math.round((easyMph + k.add) * 10) / 10;
  }
  const rep = (x, of) => ({ x, of });
  const STRIDES = rep(4, [['st', 1 / 3], ['e', 1]]);
  // [Wednesday run, Sunday long run, minutes of running straight off Saturday's bike]
  const RUNS = [
    /* 1*/ [[['w', 5], rep(4, [['e', 4], ['w', 1]]), ['w', 4]], [['w', 5], rep(4, [['e', 5], ['w', 1]]), ['w', 4]], 0],
    /* 2*/ [[['w', 5], rep(3, [['e', 7], ['w', 1]]), ['w', 4]], [['w', 5], rep(3, [['e', 8], ['w', 1]]), ['w', 4]], 0],
    /* 3*/ [[['w', 5], ['e', 20], ['w', 4]], [['w', 5], ['e', 25], ['w', 4]], 0],
    /* 4*/ [[['w', 5], ['e', 20], ['w', 4]], [['w', 5], ['e', 25], ['w', 4]], 0],
    /* 5*/ [[['w', 4], ['e', 20], STRIDES, ['w', 4]], [['w', 4], ['e', 30], ['w', 4]], 0],
    /* 6*/ [[['w', 4], ['e', 24], STRIDES, ['w', 4]], [['w', 4], ['e', 35], ['w', 4]], 0],
    /* 7*/ [[['w', 4], ['e', 10], rep(3, [['s', 3], ['e', 2]]), ['e', 5], ['w', 4]], [['w', 4], ['e', 38], ['w', 4]], 10],
    /* 8*/ [[['w', 4], ['e', 25], ['w', 4]], [['w', 4], ['e', 30], ['w', 4]], 0],
    /* 9*/ [[['w', 4], ['e', 10], rep(4, [['s', 3], ['e', 2]]), ['e', 5], ['w', 4]], [['w', 4], ['e', 40], ['w', 4]], 0],
    /*10*/ [[['w', 4], ['e', 10], rep(2, [['t', 8], ['e', 3]]), ['e', 3], ['w', 4]], [['w', 4], ['e', 42], ['w', 4]], 10],
    /*11*/ [[['w', 4], ['e', 10], rep(3, [['t', 6], ['e', 2]]), ['e', 4], ['w', 4]], [['w', 4], ['e', 45], ['w', 4]], 15],
    /*12*/ [[['w', 4], ['e', 24], STRIDES, ['w', 4]], [['w', 4], ['e', 35], ['w', 4]], 0],
    /*13*/ [[['w', 4], ['e', 10], rep(5, [['h', 3], ['e', 2]]), ['e', 4], ['w', 4]], [['w', 4], ['e', 45], ['w', 4]], 15],
    /*14*/ [[['w', 4], ['e', 10], rep(2, [['t', 10], ['e', 3]]), ['e', 3], ['w', 4]], [['w', 4], ['e', 48], ['w', 4]], 15],
    /*15*/ [[['w', 4], ['e', 10], rep(6, [['h', 2], ['e', 2]]), ['e', 4], ['w', 4]], [['w', 4], ['e', 50], ['w', 4]], 20],
    /*16*/ [[['w', 4], ['e', 24], STRIDES, ['w', 4]], [['w', 4], ['e', 38], ['w', 4]], 0],
    /*17*/ [[['w', 4], ['e', 10], ['t', 20], ['e', 5], ['w', 4]], [['w', 4], ['e', 50], ['w', 4]], 15],
    /*18*/ [[['w', 4], ['e', 10], rep(5, [['h', 3], ['e', 2]]), ['e', 4], ['w', 4]], [['w', 4], ['e', 50], ['w', 4]], 15],
    /*19*/ [[['w', 4], ['e', 10], rep(3, [['t', 8], ['e', 2]]), ['e', 3], ['w', 4]], [['w', 4], ['e', 50], ['w', 4]], 20],
    /*20*/ [[['w', 4], ['e', 10], rep(4, [['h', 4], ['e', 3]]), ['e', 3], ['w', 4]], [['w', 4], ['e', 45], ['w', 4]], 20],
    /*21*/ [[['w', 4], ['e', 10], ['t', 20], ['e', 5], ['w', 4]], [['w', 4], ['e', 45], ['w', 4]], 15],
    /*22*/ [[['w', 4], ['e', 10], rep(5, [['h', 3], ['e', 2]]), ['e', 4], ['w', 4]], [['w', 4], ['e', 40], ['w', 4]], 15],
    /*23*/ [[['w', 4], ['e', 10], rep(3, [['h', 3], ['e', 2]]), ['e', 4], ['w', 4]], [['w', 4], ['e', 30], ['w', 4]], 10],
    /*24*/ [[['w', 4], ['e', 14], STRIDES, ['w', 4]], null, 10]
  ];

  // -------------------------------------------------------------------------
  // Bike: [Tuesday workout, Saturday workout]. Ids come from workouts.js.
  // -------------------------------------------------------------------------
  const BIKES = [
    /* 1*/ ['spin30', 'spin40'],
    /* 2*/ ['ramp', 'end45'],
    /* 3*/ ['tempo3x10', 'end60'],
    /* 4*/ ['rec45', 'end45'],
    /* 5*/ ['ss3x8', 'end60'],
    /* 6*/ ['ss3x12', 'end75'],
    /* 7*/ ['tempo2x20', 'end75'],
    /* 8*/ ['rec45', 'end60'],
    /* 9*/ ['ss3x12', 'end75'],
    /*10*/ ['ramp', 'end60'],
    /*11*/ ['thr4x8', 'end75'],
    /*12*/ ['rec45', 'end60'],
    /*13*/ ['thr3x10', 'brick'],
    /*14*/ ['vo2_5x3', 'end75'],
    /*15*/ ['ou3x9', 'brick'],
    /*16*/ ['rec45', 'end60'],
    /*17*/ ['vo2_4x4', 'trisprint'],
    /*18*/ ['ramp', 'end75'],
    /*19*/ ['thr3x10', 'brick'],
    /*20*/ ['vo2_3030', 'trisprint'],
    /*21*/ ['thr4x8', 'end75'],
    /*22*/ ['vo2_5x3', 'trisprint'],
    /*23*/ ['ss3x8', 'end60'],
    /*24*/ ['openers', 'spin20']
  ];

  // -------------------------------------------------------------------------
  // Swim (weeks 9-24), yards. [reps, distance, what, rest seconds]
  // -------------------------------------------------------------------------
  const SWIMS = {
    1: { A: [[1, 100, 'easy, any stroke', 30], [6, 50, 'freestyle, easy. Long strokes, breathe every 2 or 3', 30], [4, 25, 'kick on your side, switch sides each length', 20], [1, 100, 'easy cool-down', 0]],
         B: [[1, 100, 'easy', 30], [8, 50, 'freestyle, steady', 30], [1, 100, 'easy cool-down', 0]] },
    2: { A: [[1, 200, 'easy', 30], [4, 50, 'catch-up drill: one hand waits out front for the other', 20], [4, 100, 'freestyle, steady', 30], [1, 100, 'easy cool-down', 0]],
         B: [[1, 200, 'easy', 30], [3, 200, 'freestyle, steady and even', 40], [1, 200, 'easy cool-down', 0]] },
    3: { A: [[1, 200, 'easy', 30], [4, 50, 'drill: fingertip drag', 20], [6, 100, 'freestyle, steady', 20], [4, 50, 'fast', 30], [1, 100, 'easy cool-down', 0]],
         B: [[1, 200, 'easy', 30], [1, 300, 'freestyle, steady', 45], [3, 200, 'freestyle, steady', 30], [1, 200, 'easy cool-down', 0]] },
    4: { A: [[1, 300, 'easy', 30], [4, 50, 'drill of your choice', 20], [8, 100, 'freestyle, a little quicker than steady', 20], [1, 100, 'easy cool-down', 0]],
         B: [[1, 300, 'easy', 30], [1, 500, 'freestyle, steady, no stopping. This is race distance', 60], [4, 100, 'freestyle, steady', 20], [1, 200, 'easy cool-down', 0]] },
    5: { A: [[1, 300, 'easy', 30], [8, 50, 'fast, like the first minute of a race', 30], [4, 150, 'freestyle, steady', 20], [1, 200, 'easy cool-down', 0]],
         B: [[1, 300, 'easy', 30], [1, 600, 'race simulation: start quick for 100, then settle. Lift your eyes forward every 6 strokes to practice sighting', 60], [4, 100, 'freestyle, steady', 20], [1, 200, 'easy cool-down', 0]] },
    6: { A: [[1, 300, 'easy', 30], [6, 50, 'build each one from easy to fast', 30], [1, 400, 'freestyle, steady', 30], [1, 200, 'easy cool-down', 0]],
         B: [[1, 200, 'easy', 30], [1, 500, 'race pace, with sighting', 45], [1, 200, 'easy cool-down', 0]] },
    7: { A: [[1, 300, 'easy', 30], [4, 50, 'build each one from easy to fast', 30], [1, 200, 'easy cool-down', 0]],
         B: [[1, 200, 'easy', 20], [4, 25, 'quick', 30], [1, 200, 'easy cool-down', 0]] }
  };
  const swimPhase = w => (w <= 10 ? 1 : w <= 12 ? 2 : w <= 15 ? 3 : w <= 18 ? 4 : w <= 22 ? 5 : w === 23 ? 6 : 7);
  const swimYards = sets => sets.reduce((a, s) => a + s[0] * s[1], 0);

  // -------------------------------------------------------------------------
  // Guided step builders
  // -------------------------------------------------------------------------
  const mmss = sec => { sec = Math.round(sec); return sec % 60 ? (sec >= 60 ? Math.floor(sec / 60) + ' min ' : '') + (sec % 60) + ' sec' : (sec / 60) + ' min'; };

  function runSteps(spec, easyMph, opts) {
    opts = opts || {};
    const out = [];
    const push = (kind, min, group) => {
      const k = KIND[kind], total = Math.round(min * 60);
      // Long easy blocks are cut into 10-minute pieces so there is a form check along the way.
      const pieces = kind === 'e' && total > 900 ? Math.ceil(total / 600) : 1;
      for (let p = 0; p < pieces; p++) {
        const dur = p < pieces - 1 ? 600 : total - 600 * (pieces - 1);
        const mph = speedFor(kind, easyMph);
        const form = p > 0 ? 'Form check: stand tall, hips forward, short quick steps.' : k.feel;
        out.push({ t: 'timed', dur, head: k.head, title: k.title, tone: k.tone, mph, sub: form, group: group || (pieces > 1 ? 'Part ' + (p + 1) + ' of ' + pieces : ''),
          say: k.title + ', ' + mmss(dur) + '. Treadmill at ' + mph + '.' + (p > 0 ? ' Form check. Stand tall, quick steps.' : '') });
      }
    };
    for (const item of spec) {
      if (item && item.x) for (let i = 0; i < item.x; i++) for (const s of item.of) push(s[0], s[1], 'Round ' + (i + 1) + ' of ' + item.x);
      else push(item[0], item[1]);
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

  function strengthSteps(week, which) {
    const ph = STRENGTH[strengthPhase(week)], list = ph[which] || ph.A, out = [];
    const lighter = isRecovery(week) || week === 23;
    for (const w of WARMUP) out.push(Object.assign({ t: 'timed', tone: 'easy', head: 'WARM-UP', say: w.title + ', ' + mmss(w.dur) + '.' }, w));
    list.forEach((row, n) => {
      const ex = EX[row[0]], sets = Math.max(lighter ? 2 : 1, row[1] - (lighter && row[1] > 2 ? 1 : 0)), reps = row[2];
      const place = 'Exercise ' + (n + 1) + ' of ' + list.length;
      for (let s = 1; s <= sets; s++) {
        if (ex.hold) {
          const sides = ex.side ? ['left side', 'right side'] : [''];
          sides.forEach((side, k) => {
            out.push({ t: 'timed', fig: row[0], dur: k ? 6 : 8, head: 'GET READY', tone: 'rest', title: ex.name + (side ? ', ' + side : ''), sub: ex.cues.join(' '), group: place + ' · set ' + s + ' of ' + sets,
              say: (k ? 'Switch. ' : '') + ex.name + (side ? ', ' + side : '') + ', ' + reps + ' seconds.' });
            out.push({ t: 'timed', fig: row[0], dur: reps, head: 'HOLD', tone: 'work', title: ex.name + (side ? ', ' + side : ''), sub: ex.cues.join(' '), group: place + ' · set ' + s + ' of ' + sets, say: 'Hold.' });
          });
        } else {
          out.push({ t: 'set', fig: row[0], ex: row[0], title: ex.name, setNo: s, sets, reps: reps + (ex.side ? ' each side' : ''), cues: ex.cues, load: ex.load, start: ex.start || null, group: place,
            say: s === 1 ? ex.name + '. ' + sets + ' sets of ' + reps + (ex.side ? ' each side.' : '.') : 'Set ' + s + '.' });
        }
        const last = s === sets && n === list.length - 1;
        if (s === sets && !ex.hold && (ex.load === 'db1' || ex.load === 'db2')) out.push({ t: 'felt', ex: row[0], title: ex.name, group: place });
        if (!last) {
          const nextName = s < sets ? ex.name + ', set ' + (s + 1) + ' of ' + sets : EX[list[n + 1][0]].name;
          out.push({ t: 'timed', dur: s < sets ? ph.rest : Math.min(ph.rest, 45), head: 'REST', tone: 'rest', title: 'Rest', sub: 'Next: ' + nextName, group: place, say: 'Rest.' });
        }
      }
    });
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

  // Steps for any non-bike session. prefs: {easyMph}
  function guided(session, prefs) {
    const easy = (prefs && prefs.easyMph) || 5.0;
    if (session.type === 'run') return runSteps(session.spec, easy, { hips: session.hips });
    if (session.type === 'strength') return strengthSteps(session.week, session.which);
    if (session.type === 'swim') return swimSteps(session.sets);
    if (session.type === 'race') return RACE_STEPS.map((r, i) => ({ t: 'check', head: 'RACE DAY', group: 'Step ' + (i + 1) + ' of ' + RACE_STEPS.length, title: r[0], sub: r[1] }));
    return [];
  }
  // Rough minutes for a step list: timed steps as written, 45 seconds a set, a minute per 50 yards of swimming.
  function minutesOf(steps, session) {
    if (session && session.type === 'swim') return Math.round(swimYards(session.sets) / 50 + session.sets.reduce((a, s) => a + s[0] * s[3], 0) / 60);
    let sec = 0;
    for (const s of steps) sec += s.t === 'timed' ? s.dur : s.t === 'set' ? 45 : 10;
    return Math.round(sec / 60);
  }

  // -------------------------------------------------------------------------
  // The 24 weeks
  // -------------------------------------------------------------------------
  const PHASES = [
    [1, 4, 'Rebuild', 'Get the habit back. Everything easy. Learn the lifts.'],
    [5, 8, 'Base', 'Longer rides and runs, first real bike intervals, three-set strength.'],
    [9, 12, 'Base + swim', 'Swimming starts. Two pool sessions a week.'],
    [13, 16, 'Build', 'Harder bike and run intervals. Runs straight off the bike.'],
    [17, 22, 'Race prep', 'Race-pace work and race simulations. Open water when the lake allows.'],
    [23, 24, 'Taper', 'Less work, same sharpness. Arrive fresh.']
  ];
  const phaseOf = w => PHASES.find(p => w >= p[0] && w <= p[1]);

  function buildWeeks(workouts) {
    const wk = id => (workouts || []).find(w => w.id === id);
    const weeks = [];
    for (let w = 1; w <= WEEKS_N; w++) {
      const days = [[], [], [], [], [], [], []];
      const id = (dow, tag) => 'w' + String(w).padStart(2, '0') + '-' + DOW[dow].toLowerCase() + '-' + tag;
      const add = (dow, s) => { s.id = id(dow, s.tag); s.week = w; s.dow = dow; delete s.tag; days[dow].push(s); };
      const bike = (dow, wid, extra) => {
        const def = wk(wid);
        add(dow, Object.assign({ tag: 'bike', type: 'bike', workoutId: wid, title: 'Bike: ' + (def ? def.name : wid), blurb: def ? def.desc : '' }, extra));
      };
      const run = (dow, spec, title, blurb, hips, tag) => add(dow, { tag: tag || 'run', type: 'run', spec, hips: !!hips, title, blurb });
      const strength = (dow, which) => {
        const ph = STRENGTH[strengthPhase(w)];
        add(dow, { tag: 'str', type: 'strength', which, title: 'Strength ' + (strengthPhase(w) === 4 ? '' : which + ' ') + '· ' + ph.name,
          blurb: (w === 23 ? 'Last one before the race. Drop every weight one notch and stop each set early. ' : isRecovery(w) ? 'Lighter week: one set fewer. ' : '') + ph.note });
      };
      const swim = (dow, which) => {
        const sets = SWIMS[swimPhase(w)][which];
        add(dow, { tag: 'swim', type: 'swim', sets, title: 'Swim: ' + swimYards(sets) + ' yards',
          blurb: (w >= 20 && w <= 23 && which === 'B' ? 'If a lake is warm enough, do this one in open water with a buddy and swim the same total time. ' : '') +
            'Take the iPad or a screenshot to the pool. Tick each set as you finish it.' });
      };
      const R = RUNS[w - 1], B = BIKES[w - 1];

      if (w === 24) {                                       // race week
        swim(0, 'A');
        bike(1, B[0]);
        run(2, R[0], 'Run: 14 easy + strides', 'Short and relaxed, with four quick pickups to keep the legs awake.', true);
        swim(3, 'B');
        bike(5, B[1], { blurb: 'Twenty easy minutes to check the bike works. Then the short jog below. Pick up your race packet today.' });
        run(5, [['e', 10]], 'Run: 10 min shakeout', 'Straight off the bike. Easy. Finish feeling like you could do it all again.', false, 'trun');
        add(6, { tag: 'race', type: 'race', title: 'RACE: Pigman Sprint', blurb: '500 m swim, 25 km bike, 5 km run. Pleasant Creek State Park, Palo. You are ready.' });
      } else {
        if (w >= 9) swim(0, 'A');
        strength(0, 'A');
        bike(1, B[0]);
        run(2, R[0], 'Run: ' + runTitle(R[0]), runBlurb(R[0]), true);
        if (w >= 9) swim(3, 'B');
        if (w <= 16) strength(3, 'B');
        bike(5, B[1], R[2] ? { blurb: (wk(B[1]) ? wk(B[1]).desc + ' ' : '') + 'Have your run shoes next to the bike: the run below starts the moment you get off.' } : null);
        if (R[2]) run(5, [['e', R[2]]], 'Run: ' + R[2] + ' min off the bike', 'Start within two minutes of finishing the ride. Legs will feel heavy for the first few minutes. Short quick steps.', false, 'trun');
        run(6, R[1], 'Long run: ' + runTitle(R[1]), 'Easy the whole way. If the front of a hip starts to tighten, shorten your stride and stand taller rather than pushing through.', true);
      }
      const p = phaseOf(w);
      weeks.push({ n: w, phase: p[2], focus: isRecovery(w) ? 'Recovery week. Everything a little shorter and easier so the work soaks in.' : p[3], recovery: isRecovery(w), days });
    }
    return weeks;
  }
  const flatMin = spec => spec.reduce((a, it) => a + (it.x ? it.x * flatMin(it.of) : it[1]), 0);
  const runMin = (spec, kinds) => spec.reduce((a, it) => a + (it.x ? it.x * runMin(it.of, kinds) : kinds.includes(it[0]) ? it[1] : 0), 0);
  function runTitle(spec) {
    const q = spec.find(it => it.x && it.of[0][0] !== 'st');
    const total = Math.round(runMin(spec, ['e', 's', 't', 'h', 'st']));
    if (q && q.of[0][0] === 'e') return q.x + ' × ' + q.of[0][1] + ' min run / ' + q.of[1][1] + ' min walk';
    if (q) return q.x + ' × ' + q.of[0][1] + ' min ' + KIND[q.of[0][0]].title.replace('Run ', '').toLowerCase();
    const t = spec.find(it => !it.x && it[0] === 't');
    if (t) return t[1] + ' min tempo';
    return total + ' min easy' + (spec.includes(STRIDES) ? ' + strides' : '');
  }
  function runBlurb(spec) {
    const hard = runMin(spec, ['s', 't', 'h']);
    if (spec.some(it => it.x && it.of[1] && it.of[1][0] === 'w')) return 'Run and walk. The walks are part of the plan, not a failure. Easy means you could hold a conversation.';
    if (hard) return 'Warm up easy, then ' + Math.round(hard) + ' minutes of harder running in pieces. The app tells you the treadmill speed for each piece.';
    return 'Easy running. Conversation pace the whole way.' + (spec.includes(STRIDES) ? ' Four 20-second strides at the end: fast and smooth.' : '');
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
      L.push('BEGIN:VEVENT', 'UID:erg-' + ymd(d) + '@lytridr', 'DTSTAMP:20261228T000000Z', 'DTSTART;VALUE=DATE:' + ymd(d), 'DTEND;VALUE=DATE:' + ymd(next),
        fold('SUMMARY:' + escT('Tri W' + w.n + ': ' + list.map(s => s.title).join(' + ') + (mins ? ' (' + mins + ' min)' : ''))),
        fold('DESCRIPTION:' + escT(list.map(s => s.title + '\n' + s.blurb).join('\n\n') + '\n\nOpen ERG and tap Start: ' + APP_URL)),
        'TRANSP:TRANSPARENT', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  const PLAN = { START, RACE, WEEKS_N, DOW, NOTCHES, EX, KIND, STRENGTH, SWIMS, RUNS, BIKES, PHASES, HIP_RESET, WALK_MPH, APP_URL,
    dayIndex, where, dateOf, daysToRace, nudge, speedFor, guided, minutesOf, buildWeeks, phaseOf, strengthPhase, isRecovery, swimYards, flatMin, ics };
  root.PLAN = PLAN;
  if (typeof module !== 'undefined' && module.exports) module.exports = PLAN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
