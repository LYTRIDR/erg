// ERG app, part 3 of 5: the training plan screens (Today, session preview, guided player).
// The four parts are plain scripts loaded in order by index.html and share one top-level scope
// (app.js, views.js, plan-ui.js, coach-ui.js, main.js). Split only to keep each file small.
'use strict';

// ---------------------------------------------------------------------------
// Training plan (plan.js): Today screen, session preview, and the guided player
// for runs, strength, swims and race day. Bike sessions use the ride engine above.
// ---------------------------------------------------------------------------
const P = globalThis.PLAN;
const BASE_WEEKS = P.buildWeeks(WK);                // the plan as written
let WEEKS = BASE_WEEKS;                             // ... as it stands today (see rebuild() in coach-ui.js)
const PLAN_KEY = 'erg.plan.v1';
const plan = { done: {}, weights: {}, easyMph: 5.0,
  moves: {}, skipped: {}, remap: {}, away: null, gate: null, t2: {}, openWater: {}, swim750: null, weightLog: [] };
function loadPlan() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null');
    if (!p) return;
    if (p.done && typeof p.done === 'object') plan.done = p.done;
    if (p.weights && typeof p.weights === 'object') plan.weights = p.weights;
    if (isFinite(p.easyMph) && p.easyMph >= 3 && p.easyMph <= 10) plan.easyMph = p.easyMph;
    for (const k of ['moves', 'skipped', 'remap', 't2', 'openWater']) if (p[k] && typeof p[k] === 'object') plan[k] = p[k];
    if (p.away && typeof p.away === 'object') plan.away = p.away;
    if (p.gate && Array.isArray(p.gate.log)) plan.gate = p.gate;
    if (p.swim750 && p.swim750.sec > 0) plan.swim750 = p.swim750;
    if (Array.isArray(p.weightLog)) plan.weightLog = p.weightLog;
  } catch (e) { /* ignore */ }
}
function savePlan() { try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch (e) { /* ignore */ } }
// ?date=2027-01-06 pretends it is that day (for looking ahead and for tests).
const today = () => (/^\d{4}-\d\d-\d\d$/.test(Q.get('date') || '') ? new Date(Q.get('date') + 'T12:00:00') : new Date());
const findSession = id => { for (const w of WEEKS) for (const d of w.days) for (const s of d) if (s.id === id) return s; return null; };
const SESSION_MIN = {};
function sessionMin(s) {
  if (s.type === 'bike') { const f = FLAT[s.workoutId]; return f ? (f.kind === 'ramp' ? 20 : Math.round(f.duration / 60)) : 0; }
  if (s.type === 'race') return 0;
  if (SESSION_MIN[s.id] == null) SESSION_MIN[s.id] = P.minutesOf(P.guided(s, plan), s);
  return SESSION_MIN[s.id];
}
const SPORT = { bike: 'Bike', run: 'Run', strength: 'Strength', swim: 'Swim', race: 'Race' };
const sportTag = s => '<span class="tag">' + SPORT[s.type] + '</span>';
const fmtPlanDay = d => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtPlanShort = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
function markDone(id, mins) { plan.done[id] = { at: Date.now(), mins: Math.round(mins || 0), day: todayIso() }; savePlan(); }

function openSession(id) {
  const s = findSession(id);
  if (!s) return;
  ui.planSession = id;
  if (s.type === 'bike') { ui.workoutId = s.workoutId; ui.scale = 1; go('preview'); }
  else go('session');
}

// ---- Today ----
function sessionCard(s, big) {
  const done = plan.done[s.id], m = sessionMin(s);
  return '<div class="panel pl-card sp-' + s.type + (done ? ' done' : '') + '"><div class="pl-meta">' + sportTag(s) +
    '<span class="muted">' + (m ? 'about ' + m + ' min' : '') + (done ? ' · <b class="ok">Done ✓</b>' : '') + '</span></div><h2>' + esc(s.title) + '</h2>' +
    '<p class="muted">' + esc(s.blurb) + '</p>' +
    '<button class="btn ' + (big && !done ? 'big primary' : 'wide') + '" data-act="plan-open" data-id="' + s.id + '">' + (done ? 'Do it again' : 'Start') + '</button></div>';
}
const FIRST_DOW = BASE_WEEKS[0].days.findIndex(l => l.length);          // the Kickoff week starts part way through
function viewToday() {
  const at = P.where(today()), wkNow = WEEKS[at.week - 1];
  if (ui.planWeek == null) ui.planWeek = at.week;
  const wk = WEEKS[ui.planWeek - 1], toRace = P.daysToRace(today());
  let top;
  if (at.after) top = '<div class="panel"><h2>The plan is finished.</h2><p class="muted">Race day was June 13. Pick anything from the Library.</p></div>';
  else if (at.before || (at.week === 1 && at.dow < FIRST_DOW)) {
    const first = P.dateOf(1, FIRST_DOW), n = Math.round((first - P.dateOf(1, 0)) / 864e5) - P.dayIndex(today());
    top = '<div class="panel"><h2>Your plan starts ' + fmtPlanDay(first) + '.</h2><p class="muted">' + n + (n === 1 ? ' day' : ' days') +
      ' from now. Nothing to do today. The first session is below if you want to look at it or start early.</p></div>' + wkNow.days[FIRST_DOW].map(s => sessionCard(s, false)).join('');
  } else {
    const list = P.sessionsOn(WEEKS, todayIso(), plan), left = list.filter(s => !plan.done[s.id]);
    let tomorrow = '';
    if (!left.length) {
      const nd = at.dow < 6 ? { w: at.week, d: at.dow + 1 } : at.week < P.WEEKS_N ? { w: at.week + 1, d: 0 } : null;
      const nl = nd ? P.sessionsOn(WEEKS, weekIso(nd.w, nd.d), plan) : [];
      tomorrow = '<div class="panel"><h2>' + (list.length ? 'Done for today.' : 'Rest day.') + '</h2><p class="muted">' +
        (list.length ? 'Nice work. ' : 'Nothing planned. Walk, stretch, or do nothing at all. ') +
        (nl.length ? 'Tomorrow: ' + esc(nl.map(s => s.title).join(', then ')) + '.' : nd ? 'Tomorrow is a rest day.' : '') + '</p></div>';
    }
    top = t2Panel() + tomorrow + list.map(s => sessionCard(s, s === left[0])).join('') + missedStrip();
  }
  const head = at.after ? '' : '<div class="row between" style="align-items:baseline"><h1 id="planHead">' + (at.before ? 'Starts ' + fmtPlanShort(P.dateOf(1, FIRST_DOW)) : fmtPlanDay(P.dateOf(at.week, at.dow))) + '</h1>' +
    '<span class="badge" id="planWeek" style="font-size:18px">Week ' + at.week + ' of ' + P.WEEKS_N + ' · ' + esc(wkNow.phase) + '</span></div>' +
    '<p class="muted" id="planFocus">' + toRace + ' days to the Pigman sprint. ' + esc(wkNow.focus) + '</p>';
  // the week list (any week can be browsed with the arrows)
  const every = WEEKS.flatMap(w => w.days.flat()), onDay = d => every.filter(s => P.dateFor(s, plan) === weekIso(wk.n, d));
  const days = wk.days.map((_, d) => {
    const list = onDay(d);
    const isToday = !at.before && !at.after && ui.planWeek === at.week && d === at.dow;
    return '<div class="pl-day' + (isToday ? ' now' : '') + '"><div class="pl-date"><b>' + P.DOW[d] + '</b><br><small class="muted">' + fmtPlanShort(P.dateOf(wk.n, d)) + '</small></div><div class="grow">' +
      (list.length ? list.map(s => weekRow(s)).join('') : '<div class="muted pl-rest">' + (wk.n === 1 && d < FIRST_DOW ? '—' : 'Rest') + '</div>') + '</div></div>';
  }).join('');
  const total = wk.days.reduce((a, _, d) => a + onDay(d).reduce((b, s) => b + (plan.skipped[s.id] ? 0 : sessionMin(s)), 0), 0);
  return '<div class="screen stack"><div class="topbar"><h1 style="font-size:26px;margin:0" class="muted">ERG</h1><div class="row">' +
    '<button class="btn small" data-act="go" data-to="library">Library</button>' +
    '<button class="btn small" data-act="go" data-to="history">History</button>' +
    '<button class="btn small" data-act="go" data-to="settings">Settings</button>' +
    '<button class="btn small" data-act="go" data-to="connect">' + (state.trainer ? esc(state.trainer.name) : 'Connect') + '</button></div></div>' +
    head + coachTop() + top +
    '<div class="row between" style="margin-top:26px"><button class="btn small" data-act="plan-week" data-d="-1"' + (wk.n <= 1 ? ' disabled' : '') + '>‹</button>' +
    '<div style="text-align:center"><h2 style="margin:0">Week ' + wk.n + ' · ' + esc(wk.phase) + '</h2><small class="muted">' + fmtPlanShort(P.dateOf(wk.n, 0)) + ' – ' + fmtPlanShort(P.dateOf(wk.n, 6)) +
    ' · about ' + fmtHM(total * 60) + (wk.recovery ? ' · recovery week' : '') + '</small></div>' +
    '<button class="btn small" data-act="plan-week" data-d="1"' + (wk.n >= P.WEEKS_N ? ' disabled' : '') + '>›</button></div>' +
    '<div class="list">' + days + '</div>' +
    '<button class="btn wide" data-act="go" data-to="race">Race plan' + (P.where(today()).week < RACE_FROM && !P.where(today()).after ? ' (unlocks week ' + RACE_FROM + ')' : '') + '</button>' +
    '<button class="btn wide" data-act="plan-ics">Add the whole plan to my calendar</button></div>';
}
function weekRow(s) {
  const done = plan.done[s.id], m = sessionMin(s);
  const note = done ? '' : plan.skipped[s.id] ? 'skipped · ' : plan.moves[s.id] ? 'moved here · ' : '';
  return '<button class="item pl-row sp-' + s.type + '" data-act="plan-open" data-id="' + s.id + '">' + sportTag(s) + '<b class="pl-name">' + esc(s.title) + '</b>' +
    '<span class="pl-min muted">' + note + (done ? '<b class="ok">✓</b> ' : '') + (m ? 'about ' + m + ' min' : '') + '</span></button>';
}

// ---- Session preview (everything except bike rides) ----
const aboutMin = sec => 'about ' + Math.max(1, Math.round(sec / 60)) + ' min';
function outline(steps) {
  if (steps.some(s => s.block)) {                              // strength: one line per exercise with its time
    return P.blocks(steps).map(b => '<li>' + esc(b.title + ' · ' + b.dose + ' · ' + aboutMin(b.sec)) + (b.optional ? ' <span class="muted">(last set optional)</span>' : '') +
      (b.ex ? '<div class="muted why" style="font-size:15px">' + esc(P.EX[b.ex].why) + '</div>' : '') + '</li>').join('');
  }
  const rows = [];
  for (const s of steps) {
    const text = s.t === 'check' ? s.title + '. ' + s.sub : s.title + ' ' + fmtClock(s.dur) + (s.mph ? ' @ ' + s.mph.toFixed(1) + ' mph' : '');
    const last = rows[rows.length - 1];
    if (last && last.text === text) last.n++; else rows.push({ text, n: 1 });
  }
  return rows.map(r => '<li>' + (r.n > 1 ? r.n + ' × ' : '') + esc(r.text) + '</li>').join('');
}
// No figure: just the name. Moving figures are heavy, so lists and the waiting tiles use the still form.
const figSvg = (key, opts) => (globalThis.FIG && FIG.has(key) ? FIG.svg(key, opts) : '');
const STILL = { still: 1 };
function figStrip(steps) {
  const seen = [], cells = [];
  for (const b of P.blocks(steps)) {
    const svg = b.ex && !seen.includes(b.fig) ? figSvg(b.fig, STILL) : '';
    if (!svg) continue;
    seen.push(b.fig);
    cells.push('<div class="fg-cell">' + svg + '<b>' + esc(b.title) + '</b></div>');
  }
  return cells.length ? '<div class="fg-strip">' + cells.join('') + '</div>' : '';
}
function viewSession() {
  const s = findSession(ui.planSession);
  if (!s) return viewToday();
  const steps = P.guided(s, plan), m = P.minutesOf(steps, s), done = plan.done[s.id];
  const tm = state.treadmill;
  const held = s.off || 0, shownEasy = paceNow(curWeekNo());
  const water = s.openWater ? '<div class="chips" id="water">' + [['', 'Pool'], ['1', 'Open water']].map(o => '<button class="chip' + (!!s.open === !!o[0] ? ' on' : '') + '" data-act="open-water" data-id="' + s.id + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>' +
    (s.open ? '<div class="note">Never swim alone. Skip open water if it is below 60 F.</div>' : '') : '';
  const speed = s.type === 'run' ? '<button class="btn wide" data-act="go" data-to="connect">' + (tm ? 'Treadmill: ' + esc(tm.name) : 'Connect Treadmill (optional)') + '</button>' +
    '<div class="panel stack"><div class="row between"><span><b>Your easy speed</b> <span class="muted">this week (a pace you can talk at)</span></span>' +
    '<span class="stepper"><button class="btn" data-act="plan-mph" data-d="-0.1">−</button><span class="val" id="easyMph" style="font-size:32px;min-width:120px">' + shownEasy.toFixed(1) +
    ' mph</span><button class="btn" data-act="plan-mph" data-d="0.1">+</button></span></div>' +
    '<div class="muted">Changing this shifts every speed in every run by the same amount. The plan adds 0.2 every four weeks when your runs say you are ready. Set the treadmill to 1% incline.</div>' +
    (held ? '<div class="note info">The speeds below are held ' + held.toFixed(1) + ' mph under the written plan. Tapping + or − clears the hold.</div>' : '') + '</div>' : '';
  const gear = s.type === 'strength' ? '<div class="note">You need: the SelectTech dumbbells, resistance bands, a sturdy chair or step, a door to anchor a band and floor space. ' + (steps.some(x => x.note) ? esc(P.HEAVY_NOTE) + ' ' : '') + 'Press Start and follow along: it runs itself, and asks how the weights felt at the end.</div>' : '';
  return '<div class="screen stack"><div class="topbar"><button class="btn small" data-act="plan-home">‹ Today</button>' +
    '<span class="muted">' + planDateText(s) + ' · week ' + s.week + '</span></div>' +
    '<div><h1>' + esc(s.title) + '</h1><div class="muted" style="font-size:22px">' + (m ? 'About ' + m + ' min' : '') + (done ? ' · done ' + fmtDay(done.at) : '') + '</div></div>' +
    '<p>' + esc(s.blurb) + '</p>' + gear + speed + water +
    '<button class="btn big primary" data-act="plan-start">Start</button>' +
    figStrip(steps) + '<ol class="steps">' + outline(steps) + '</ol>' +
    (done ? '' : '<button class="btn wide" data-act="plan-mark">I did this already — mark it done</button>') + '</div>';
}

// ---- Guided player ----
function startGuide(id) {
  const s = findSession(id);
  if (!s) return;
  const steps = P.guided(s, plan);
  if (!steps.length) return;
  if (ui.t2 && ui.t2.brickId === id) { stopT2(); ui.t2 = null; }
  ui.g = { session: s, steps, i: -1, left: 0, paused: false, elapsed: 0, beeped: 0, finished: false, run: null,
    tiles: s.type === 'strength' ? P.blocks(steps) : null, extra: 0, reached: 0, felt: {}, feltSaved: false };
  if (s.type === 'run') {
    const fresh = state.treadmill && ageOf(belt.distAt) <= 5;
    ui.g.run = { startedAt: Date.now(), samples: [], mon: C.hrCeilingMonitor(), acc: 0, dist: 0, real: fresh, last: fresh ? belt.distanceM : null, clock: 0, sec: 0 };
  }
  ui.armed = null;
  unlockAudio(); acquireWake();
  lastTick = performance.now();
  state.screen = 'guide';
  enterStep(0);
}
const weightFor = exId => P.weightOf(exId, plan.weights);          // pounds; 0 = bodyweight
function setWeight(ex, w) {                                        // the log feeds the weekly review
  const from = weightFor(ex);
  if (w !== from) plan.weightLog = plan.weightLog.concat({ ex, from, to: w, day: todayIso() }).slice(-300);
  plan.weights[ex] = { w, at: Date.now() };
}
const lbText = w => (w ? w + ' lb' : 'bodyweight');
const nudgeFor = (exId, dir) => P.nudge(weightFor(exId), dir, P.EX[exId].bare);
function enterStep(i) {
  const g = ui.g;
  if (i >= g.steps.length) { finishGuide(true); return; }
  g.i = i;
  const st = g.steps[i];
  g.left = st.t === 'timed' ? st.dur : 0; g.beeped = 0; g.sent = false; g.extra = 0; g.marked = 0;
  g.reached = Math.max(g.reached, i);
  if (st.mph && state.treadmill && state.treadmill.announce) state.treadmill.announce(st.mph);
  if (!st.mph && g.run && state.treadmill && state.treadmill.announce) state.treadmill.announce(0);
  if (st.say) say(st.say);
  render();
}

// ---- Runs: treadmill readings, distance and samples ----
function runDistance(total) {                 // called for every treadmill distance reading
  const g = ui.g, R = g && !g.finished && g.run;
  if (!R) return;
  if (R.last != null) R.acc += total >= R.last ? total - R.last : total;       // the console may restart its count
  else { R.acc = Math.max(R.acc, R.dist); if (R.dist > 20) R.partial = true; }       // late or resumed: carry the estimate so far
  R.last = total; R.real = true; R.dist = R.acc;
}
function runTick(g, dtSec, st) {
  const R = g.run, mph = st.mph || null;
  if (!mph) return;                                            // hip reset and the like: not part of the run
  if (R.real && ageOf(belt.distAt) > 10) { R.real = false; R.last = null; R.partial = true; }     // treadmill went quiet
  if (!R.real) R.dist += C.mphToKph(mph) / 3.6 * dtSec;        // no treadmill distance: estimate from the target
  R.clock += dtSec;
  while (R.sec < Math.floor(R.clock)) {
    R.sec++;
    R.samples.push({ t: R.sec - 1, target: mph, mph: beltNow() == null ? null : Math.round(beltNow() * 100) / 100,
      hr: heartRate(5), dist: Math.round(R.dist * 10) / 10 });
    const type = P.runType(g.session);                        // easy and long runs only, never intervals or bricks
    if (R.mon.feed(R.sec, heartRate(5), ceilingBpm(), (type === 'easy' || type === 'long') && st.head === 'EASY RUN')) hrWarn('Heart rate is above easy. Slow the belt by 0.2.');
  }
}
const beltNow = () => (state.treadmill && ageOf(belt.at) <= 5 ? belt.mph : null);
const miles = m => (m / 1609.344).toFixed(2);
async function saveRun(g) {
  const R = g.run, ss = R.samples;
  const avg = key => { const v = ss.map(x => x[key]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const hrs = ss.map(x => x.hr).filter(x => x != null);
  const rec = { id: R.startedAt, startedAt: R.startedAt, workoutId: g.session.id, name: g.session.title, cat: 'run', kind: 'run', ftp: null,
    duration: ss.length, dist: R.dist, est: !R.real || !!R.partial, m: { avgTarget: avg('target') || 0, avgMph: avg('mph'), avgHr: avg('hr'), maxHr: hrs.length ? Math.max(...hrs) : null },
    day: todayIso(), feel: null, planId: g.session.id, runType: P.runType(g.session), drift: C.drift(ss, 'run') };
  if (rec.runType === 'easy' || rec.runType === 'long') rec.mpb = C.metresPerBeat(ss);
  g.rec = rec;
  try { await RideStore.put(rec, ss); await refreshHistory(); } catch (e) { toast('Could not save this run.'); }
}
function tmReady(st) {
  const tm = state.treadmill;
  return !!(st && st.mph && tm && tm.state === 'connected' && tm.canSetSpeed && state.settings.tmControl);
}
async function setTreadmill() {                // only ever called from a tap on "Set N mph"
  const g = ui.g, st = g && g.steps[g.i];
  if (!g || g.finished || g.paused || g.sending || !tmReady(st)) return;
  const i = g.i;
  g.sending = true; render();
  const result = await state.treadmill.setSpeed(st.mph, () => ui.g === g && !g.finished && !g.paused && g.i === i && state.settings.tmControl);
  g.sending = false;
  if (result === 'refused') { state.settings.tmControl = false; savePrefs(); toast(TM_REFUSED); }
  else if (result === 'ok' && g.i === i) g.sent = true;
  if (ui.g === g && state.screen === 'guide') render();
}
function beltLine(g, st) {                     // what the treadmill is doing against what it should be
  const now = beltNow(), R = g.run;
  const on = st.mph && now != null && Math.abs(now - st.mph) <= 0.1 + 1e-9;
  return (state.treadmill ? '<span>Belt <b id="gBelt" class="' + (on ? 'on' : '') + '">' + (now == null ? '—' : now.toFixed(1)) + '</b> mph</span>' : '') +
    (st.mph ? '<span>Target <b>' + st.mph.toFixed(1) + '</b> mph</span>' : '') +
    '<span><b id="gDist">' + miles(R.dist) + '</b> mi' + (R.real ? '' : ' est.') + '</span>';
}

function guideTick(dtSec) {
  const g = ui.g;
  if (state.treadmill && state.treadmill.step) state.treadmill.step(g && g.paused ? 0 : dtSec);
  if (!g || g.finished || g.paused) return;
  g.elapsed += dtSec;
  const st = g.steps[g.i];
  if (g.run) runTick(g, Math.min(dtSec, st.t === 'timed' ? Math.max(0, g.left) : dtSec), st);
  if (st.t !== 'timed') { updateGuide(); return; }
  g.left -= dtSec;
  if (st.marks) {                                    // "switch sides", "halfway"
    const into = st.dur + g.extra - g.left;
    let due = null;
    while (g.marked < st.marks.length && into >= st.marks[g.marked].at) due = st.marks[g.marked++];
    if (due && g.left > 0) say(due.say);
  }
  const whole = Math.ceil(g.left);
  if (st.dur >= 10 && whole <= 3 && whole >= 1 && g.beeped !== whole) { g.beeped = whole; beep(); }
  if (g.left <= 0) { const carry = g.left; enterStep(g.i + 1); if (ui.g && !ui.g.finished && ui.g.steps[ui.g.i].t === 'timed') ui.g.left += carry; }
  else updateGuide();
}
function finishGuide(completed) {
  const g = ui.g;
  if (!g || g.finished) return;
  g.finished = true;
  releaseWake();
  try { if ('speechSynthesis' in window && SPEED === 1) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  const enough = completed || g.i >= 0.7 * g.steps.length;
  if (enough) { markDone(g.session.id, g.elapsed / 60); if (completed) say('Session complete. Nice work.'); }
  g.counted = enough;
  if (state.treadmill && state.treadmill.announce) state.treadmill.announce(0);
  if (g.run && g.run.samples.length >= 60) saveRun(g);
  state.screen = 'gdone'; render();
}
const TONE_COL = { rest: 'var(--z1)', easy: 'var(--z2)', work: 'var(--z4)', hard: 'var(--z6)' };
function nextUp(g) {
  for (let k = g.i + 1; k < g.steps.length; k++) {
    const n = g.steps[k];
    if (n.t === 'felt') continue;
    if (n.t === 'set') return 'Next: ' + n.title + (n.setNo > 1 ? ', set ' + n.setNo : ' · ' + n.sets + ' × ' + n.reps);
    if (n.t === 'check') return 'Next: ' + n.title;
    return 'Next: ' + n.title + ' ' + fmtClock(n.dur) + (n.mph ? ' @ ' + n.mph.toFixed(1) + ' mph' : '');
  }
  return 'Next: finished';
}
function viewGuide() {
  const g = ui.g;
  if (!g) return viewToday();
  if (g.tiles) return viewStrength(g);
  const st = g.steps[g.i];
  let main, action;
  if (st.t === 'timed') {
    main = '<div class="g-head" style="color:' + TONE_COL[st.tone || 'easy'] + '">' + esc(st.head || '') + '</div>' +
      '<div class="g-num" id="gNum">' + fmtClock(Math.max(0, Math.ceil(g.left))) + '</div>' +
      '<div class="g-title">' + esc(st.title) + (st.mph ? ' · <b>' + st.mph.toFixed(1) + ' mph</b>' : '') + '</div>' +
      (g.run ? '<div class="g-belt" id="gBeltLine">' + beltLine(g, st) + '</div>' : '') +
      (tmReady(st) && !g.paused ? '<button class="btn primary big g-set" id="gSet" data-act="g-set"' + (g.sending ? ' disabled' : '') + '>' +
        (g.sending ? 'Sending…' : g.sent ? 'Sent ✓ · Set ' + st.mph.toFixed(1) + ' mph again' : 'Set ' + st.mph.toFixed(1) + ' mph') + '</button>' : '') +
      '<div class="g-sub">' + esc(st.sub || '') + '</div>';
    action = '<button class="btn' + (st.head === 'REST' ? ' primary' : '') + '" id="gGo" data-act="g-skip">' + (st.head === 'REST' ? 'Skip rest' : 'Skip') + '</button>';
  } else {
    main = '<div class="g-head" style="color:#35b6c9">' + esc(st.head || '') + '</div><div class="g-reps" style="font-size:clamp(44px,10vh,96px)">' + esc(st.title) + '</div>' +
      '<div class="g-sub" style="font-size:clamp(20px,3.4vh,30px)">' + esc(st.sub || '') + '</div>';
    action = '<button class="btn primary" id="gGo" data-act="g-next">Done</button>';
  }
  const fig = st.fig ? figSvg(st.fig) : '';
  if (fig) main = '<div class="g-fig">' + fig + '<small class="muted">start → finish, on repeat</small></div><div class="g-txt">' + main + '</div>';
  return '<section class="ride guide" id="guide"><div class="r-top"><span class="name">' + esc(g.session.title) + (g.paused ? ' · PAUSED' : '') + '</span>' +
    '<span class="clock" id="gClock">' + fmtClock(Math.floor(g.elapsed)) + '</span><span class="badge" id="gStep">' + (g.i + 1) + ' / ' + g.steps.length + '</span></div>' +
    '<div class="g-main' + (fig ? ' hasfig' : '') + '">' + main + '</div>' +
    '<div class="r-int"><div class="n" style="text-align:left">' + esc(st.group || '') + '</div><div class="n" id="gNext">' + esc(nextUp(g)) + '</div></div>' +
    '<div class="g-bar"><i id="gBar" style="width:' + (g.i / g.steps.length * 100).toFixed(1) + '%"></i></div>' +
    '<div class="r-btns g-btns"><button class="btn" id="gPause" data-act="g-pause">' + (g.paused ? 'Resume' : 'Pause') + '</button>' +
    '<button class="btn" id="gBack" data-act="g-back"' + (g.i ? '' : ' disabled') + '>Back</button>' + action +
    '<button class="btn' + (ui.armed === 'g-end' ? ' armed' : '') + '" id="gEnd" data-act="g-end">' + (ui.armed === 'g-end' ? 'End now?' : 'End') + '</button></div></section>';
}
// ---- Hands-free strength player: four exercises on screen, all on the clock ----
const timeLeft = g => g.steps.slice(g.i + 1).reduce((a, s) => a + s.dur, 0) + Math.max(0, g.left);
const clockLeft = g => fmtClock(Math.ceil(timeLeft(g)));
const barPct = g => { const total = P.secondsOf(g.steps); return clamp((total - timeLeft(g)) / total * 100, 0, 100).toFixed(1); };
function weightText(b) {
  if (b.load === 'band') return 'resistance band';
  if (b.load !== 'db1' && b.load !== 'db2') return 'no equipment';
  const w = weightFor(b.ex);
  return w ? w + ' lb' + (b.load === 'db2' ? ' in each hand' : ', one dumbbell') : 'bodyweight';
}
function cueText(st, b) {
  if (st.change) return 'Other side. ' + st.cues[2];
  if (st.rest && st.setNo === 1) {
    const ready = b.load === 'db2' && weightFor(b.ex) ? 'your dumbbells ready.' : b.load === 'db1' && weightFor(b.ex) ? 'your dumbbell ready.' : b.load === 'band' ? 'your band.' : 'into position.';
    return 'Next up. Get ' + ready + ' ' + st.cues[0] + (st.note ? ' ' + st.note : '');
  }
  if (st.rest && st.note) return st.note;
  return st.cues[(st.setNo - 1) % st.cues.length];
}
function tile(g, b) {
  const st = g.steps[g.i], on = b.block === st.block;
  const todo = g.steps.slice(g.i).filter(s => s.block === b.block && !s.rest).map(s => s.setNo);   // sets with a side or more to go
  const finished = !on && !g.steps.slice(g.i).some(s => s.block === b.block);
  let dots = '';
  for (let n = 1; n <= b.sets; n++) dots += '<i class="' + (!todo.includes(n) ? 'full' : on && st.setNo === n ? 'now' : '') + '"></i>';
  let live = '';
  if (on) {
    const db = b.load === 'db1' || b.load === 'db2';
    live = '<div class="t-live"><span class="t-head">' + (st.rest ? st.head : st.head === 'WARM-UP' ? 'WARM-UP' : 'SET ' + st.setNo + ' OF ' + st.sets + (st.side ? ' · ' + st.side.toUpperCase() : '') + (st.optional ? ' · OPTIONAL' : '')) + '</span>' +
      '<span class="t-num' + (st.rest ? ' rest' : '') + '" id="gNum">' + fmtClock(Math.max(0, Math.ceil(g.left))) + '</span></div>' +
      '<div class="t-cue">' + esc(cueText(st, b)) + '</div>' +
      (db ? '<div class="t-w"><button class="btn" data-act="g-w" data-d="-1" aria-label="Lighter">−</button><span id="gW">' + lbText(weightFor(b.ex)) + '</span>' +
        '<button class="btn" data-act="g-w" data-d="1" aria-label="Heavier">+</button></div>' : '');
  }
  const svg = figSvg(b.fig, on ? undefined : STILL);            // only the current move is animated
  return '<div class="tile' + (on ? ' cur' : '') + (finished ? ' fin' : '') + '" data-block="' + b.block + '">' +
    (svg ? '<div class="t-fig">' + svg + '</div>' : '') + '<div class="t-body">' +
    '<div class="t-name">' + (finished ? '<b class="ok">✓</b> ' : '') + esc(b.title) + '</div>' +
    '<div class="t-dose">' + esc(b.dose) + ' <span class="muted">' + aboutMin(b.sec) + '</span><span class="t-dots">' + dots + '</span></div>' +
    (on ? '' : '<div class="t-eq muted">' + esc(weightText(b)) + '</div>') +
    live + '</div></div>';
}
function viewStrength(g) {
  const at = g.tiles.findIndex(b => b.block === g.steps[g.i].block);
  const from = clamp(at - 1, 0, Math.max(0, g.tiles.length - 4));       // one done, the current one, two coming
  return '<section class="ride guide strength" id="guide"><div class="r-top"><span class="name">' + esc(g.session.title) + (g.paused ? ' · PAUSED' : '') + '</span>' +
    '<span class="clock"><b id="gLeft">' + clockLeft(g) + '</b> left</span><span class="badge" id="gStep">' + (at + 1) + ' / ' + g.tiles.length + '</span></div>' +
    '<div class="g-bar"><i id="gBar" style="width:' + barPct(g) + '%"></i></div>' +
    '<div class="tiles">' + g.tiles.slice(from, from + 4).map(b => tile(g, b)).join('') + '</div>' +
    '<div class="r-btns g-btns s-btns"><button class="btn" id="gPause" data-act="g-pause">' + (g.paused ? 'Resume' : 'Pause') + '</button>' +
    '<button class="btn" id="gBack" data-act="g-back">Back</button>' +
    '<button class="btn" id="gPlus" data-act="g-plus">+15 s</button>' +
    '<button class="btn primary" id="gGo" data-act="g-skip">Skip</button>' +
    '<button class="btn' + (ui.armed === 'g-end' ? ' armed' : '') + '" id="gEnd" data-act="g-end">' + (ui.armed === 'g-end' ? 'End now?' : 'End') + '</button></div></section>';
}
function updateGuide() {
  const g = ui.g;
  if (!g || !$('guide')) return;
  setText('gClock', fmtClock(Math.floor(g.elapsed)));
  if (g.tiles) { setText('gLeft', clockLeft(g)); $('gBar').style.width = barPct(g) + '%'; }
  if (g.steps[g.i].t === 'timed') setText('gNum', fmtClock(Math.max(0, Math.ceil(g.left))));
  if (g.run && $('gBeltLine')) $('gBeltLine').innerHTML = beltLine(g, g.steps[g.i]);
}
// dumbbell exercises with at least one set reached
function liftsDone(g) {
  if (!g.tiles) return [];
  const seen = new Set(g.steps.slice(0, g.reached + 1).filter(s => !s.rest).map(s => s.block));
  return g.tiles.filter(b => (b.load === 'db1' || b.load === 'db2') && seen.has(b.block));
}
function viewGuideDone() {
  const g = ui.g;
  if (!g) return viewToday();
  const at = P.where(today()), rest = at.before || at.after ? [] : P.sessionsOn(WEEKS, todayIso(), plan).filter(s => !plan.done[s.id]);
  const lifts = liftsDone(g);
  const feltRows = lifts.length ? '<div class="panel stack" id="felt"><h2>How did the weights feel?</h2>' + lifts.map(b => '<div class="felt-row"><span><b>' + esc(b.title) + '</b><br><span class="muted">' +
    esc(weightText(b)) + '</span></span><span class="felt-opts">' + [[1, 'Easy'], [0, 'Right'], [-1, 'Hard']].map(o => {
      const on = (g.felt[b.ex] || 0) === o[0];
      return '<button class="btn' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="g-felt" data-ex="' + b.ex + '" data-v="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</span></div>').join('') + '<p class="muted">Easy goes up a notch next time, hard goes down.</p></div>' : '';
  return '<div class="screen stack"><h1>' + (g.counted ? 'Done.' : 'Stopped early.') + '</h1>' +
    '<div class="stats"><div class="stat"><small>Session</small><b style="font-size:22px">' + esc(g.session.title) + '</b></div>' +
    '<div class="stat"><small>Time</small><b>' + fmtClock(Math.floor(g.elapsed)) + '</b></div>' +
    (g.run ? '<div class="stat"><small>Distance' + (g.run.real ? '' : ' (est.)') + '</small><b>' + miles(g.run.dist) + ' mi</b></div>' : '') + '</div>' +
    (g.rec ? feelRow(g.rec) + '<p class="muted">Saved to History, where you can export it.</p>' : '') + swimTimeRow(g) +
    '<p class="muted">' + (g.counted ? 'It is ticked off on your plan.' : 'Not ticked off, because less than most of it was done. Start it again any time, or mark it done from its page.') + '</p>' +
    (rest.length ? '<div class="panel"><b>Still on today’s list:</b> ' + esc(rest.map(s => s.title).join(', ')) + '</div>' : '') +
    feltRows + '<button class="btn big primary" data-act="' + (lifts.length ? 'g-done' : 'plan-home') + '">' + (lifts.length ? 'Done' : 'Back to Today') + '</button></div>';
}

function saveTextFile(text, name, mime, title) {
  (async () => {
    try {
      const file = new File([text], name, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    if ('download' in a) { a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    else window.open(url);
  })();
}

const PLAN_ACT = {
  'plan-open': d => openSession(d.id),
  'plan-home': () => { ui.planSession = null; ui.g = null; go('today'); },
  'plan-week': d => { ui.planWeek = clamp((ui.planWeek || 1) + Number(d.d), 1, P.WEEKS_N); render(); },
  'plan-mph': d => overridePace(Number(d.d)),
  'plan-start': () => startGuide(ui.planSession),
  'plan-mark': () => { const s = findSession(ui.planSession); if (s) { markDone(s.id, sessionMin(s)); ui.planSession = null; go('today'); } },
  'plan-ics': () => saveTextFile(P.ics(WEEKS, sessionMin), 'pigman-training-plan.ics', 'text/calendar', 'Pigman training plan'),
  'g-set': () => { setTreadmill(); },
  'g-next': () => { if (ui.g && !ui.g.finished) enterStep(ui.g.i + 1); },
  'g-skip': () => {
    const g = ui.g;
    if (!g || g.finished) return;
    const st = g.steps[g.i];
    // strength, mid-set: on to the next set; a new exercise keeps its changeover rest
    const next = g.steps[g.i + 1];
    enterStep(g.tiles && !st.rest && next && next.rest && !next.change && next.block === st.block ? g.i + 2 : g.i + 1);
  },
  'g-back': () => {
    const g = ui.g;
    if (!g || g.finished) return;
    if (!g.tiles) { if (g.i) enterStep(g.i - 1); return; }
    let k = g.i;                                                     // restart this set (from a rest: the set before)
    while (k > 0 && g.steps[k].rest) k--;
    enterStep(k);
  },
  'g-plus': () => { const g = ui.g; if (!g || g.finished) return; g.left += 15; g.extra += 15; g.beeped = 0; updateGuide(); },
  'g-pause': () => { const g = ui.g; if (!g) return; g.paused = !g.paused; lastTick = performance.now(); if (g.paused) { try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } } render(); },
  'g-w': d => {
    const g = ui.g, st = g && g.steps[g.i];
    if (!g || g.finished || !st || !st.ex) return;
    setWeight(st.ex, nudgeFor(st.ex, Number(d.d))); savePlan(); render();
  },
  'g-felt': d => { const g = ui.g; if (!g || !g.finished) return; g.felt[d.ex] = Number(d.v); render(); },
  'g-done': () => {
    const g = ui.g;
    if (g && g.finished && !g.feltSaved) {
      g.feltSaved = true;
      for (const b of liftsDone(g)) {
        const v = g.felt[b.ex] || 0;
        setWeight(b.ex, v ? nudgeFor(b.ex, v) : weightFor(b.ex));
      }
      savePlan();
    }
    PLAN_ACT['plan-home']();
  },
  'g-end': () => { if (ui.armed === 'g-end') { ui.armed = null; finishGuide(false); } else arm('g-end'); }
};

