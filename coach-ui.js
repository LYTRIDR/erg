// ERG app, part 4 of 5: feedback, heart rate, the adapting plan, weekly review, T2 timer and race plan.
// Shares one top-level scope with app.js, views.js, plan-ui.js and main.js. The rules live in plan.js and core.js.
'use strict';

const todayIso = () => P.isoLocal(today());
const dayOfMs = ms => P.isoLocal(new Date(ms));
const fmtIso = iso => fmtPlanShort(new Date(iso + 'T00:00:00Z'));
const weekIso = (week, dow) => P.isoOf(P.dateOf(week, dow));
const planDateText = s => fmtPlanDay(new Date(P.dateFor(s, plan) + 'T00:00:00Z'));
const planSport = s => SPORT[s.type];

// ---- the weeks as they stand today (time-away remap, pace holds, open water) ----
let gateNow = null;                                   // the gate in use; saved unless ?date= is only a preview
function rebuild() {
  WEEKS = P.adapt(BASE_WEEKS, { remap: plan.remap, gate: gateNow || plan.gate, openWater: plan.openWater, workouts: WK });
  for (const k of Object.keys(SESSION_MIN)) delete SESSION_MIN[k];
}
const runRecords = () => ui.history.filter(h => h.kind === 'run').map(h => ({ day: h.day || dayOfMs(h.startedAt), startedAt: h.startedAt, feel: h.feel || null,
  runType: h.runType || null, drift: h.drift == null ? null : h.drift, mpb: h.mpb == null ? null : h.mpb }));
// A ?date= preview must not store pace decisions for weeks that have not happened.
const keepGate = () => { if (!Q.has('date') || TESTING) plan.gate = gateNow; };
// Only call once the saved rides are loaded: a pace decision made without them would be a guess.
function advanceGate() {
  const at = P.where(today());
  if (!at.before) {
    gateNow = P.gateAdvance(gateNow || plan.gate, at.week, runRecords());
    keepGate(); savePlan();
  }
  rebuild();
}
const curGate = () => gateNow || plan.gate || P.gateStart();
const curWeekNo = () => P.where(today()).week;
const srcRefOf = week => (plan.remap && plan.remap[week] ? plan.remap[week] : week) - 1;     // whose runs this week uses
// How much this week's easy pace is held down, in mph.
const heldNow = () => P.gateOffset(curGate(), curWeekNo(), srcRefOf(curWeekNo()));
const paceNow = week => P.easyPace(curGate(), week, srcRefOf(week), plan.easyMph);     // easy pace in a week, as run
function overridePace(d) {                            // the easy-pace buttons: this week's pace moves by d, holds are cleared
  plan.easyMph = clamp(Math.round((plan.easyMph - heldNow() + d) * 10) / 10, 3, 10);
  gateNow = P.gateOverride(curGate(), curWeekNo()); keepGate();
  savePlan(); rebuild(); render();
}
const gateEntry = week => curGate().log.find(x => x.week === week);
const gateLine = week => { const e = gateEntry(week); return e ? P.gateText(e, paceNow(week)) : ''; };

// ---- How did it feel? ----
const FEELS = [['easy', 'Easy'], ['right', 'About right'], ['hard', 'Hard']];
const feelRow = rec => '<div class="panel stack" id="feel"><b>How did it feel? <span class="muted">(optional)</span></b><div class="feel-opts">' +
  FEELS.map(f => '<button class="btn' + (rec.feel === f[0] ? ' on' : '') + '" aria-pressed="' + (rec.feel === f[0]) + '" data-act="feel" data-v="' + f[0] + '">' + f[1] + '</button>').join('') + '</div></div>';
function setFeel(v) {
  const rec = state.screen === 'gdone' ? ui.g && ui.g.rec : state.summary && state.summary.rec;
  if (!rec) return;
  rec.feel = v;
  RideStore.update(rec).then(refreshHistory).catch(() => {});
  render();
}

// ---- Heart rate ----
let testHr = null;                                    // test mode only: a steady made-up heart rate
const heartRate = maxAge => (testHr != null ? testHr : ageOf(state.live.hrAt) <= maxAge ? state.live.hr : null);
const isTestRide = h => h.kind === 'ramp' || h.kind === '20min';
function easyCeiling() {                              // {bpm, on, est}
  const max = Math.max(0, ...ui.history.filter(h => isTestRide(h) && h.m && h.m.maxHr).map(h => h.m.maxHr));
  const est = C.easyCeilingFrom(max), mine = state.hrCeil.bpm;
  const bpm = mine != null ? mine : est;
  return { bpm, on: bpm != null && state.hrCeil.on !== false, est: mine == null && bpm != null };
}
const ceilingBpm = () => { const c = easyCeiling(); return c.on ? c.bpm : null; };
function ceilingSettings() {
  const c = easyCeiling(), none = c.bpm == null;
  const b = d => '<button class="btn" data-act="ceil-step" data-d="' + d + '"' + (none ? ' disabled' : '') + '>' + (d > 0 ? '+' : '−') + Math.abs(d) + '</button>';
  return '<div class="panel stack" id="ceil"><h3>Easy heart-rate ceiling</h3><div class="stepper">' + b(-5) + b(-1) +
    '<div class="val" id="ceilVal">' + (none ? '—' : c.bpm) + '</div>' + b(1) + b(5) + '</div>' +
    '<button class="btn wide' + (c.on ? ' on' : '') + '" data-act="ceil-on" aria-pressed="' + c.on + '" style="justify-content:space-between"' + (none ? ' disabled' : '') +
    '><span>Warn me when easy is too hard</span><b>' + (c.on ? 'On' : 'Off') + '</b></button><div class="muted" id="ceilWhy">' +
    (none ? 'Off. It needs a Ramp Test or 20-Minute Test ridden with a heart rate strap.'
      : 'Beats per minute' + (c.est ? ', est. from your test (77% of the highest)' : ', set by you') + '. If you stay above it for 2 minutes on an easy run or ride, the app tells you. On rides it also takes 5% off.') +
    '</div></div>';
}
function ceilStep(d) {
  const c = easyCeiling();
  if (c.bpm == null) return;
  state.hrCeil.bpm = clamp(c.bpm + d, 90, 220); savePrefs(); render();
}
function hrWarn(text) { say(text); toast(text, { ms: 12000 }); }
const easyRide = w => w.cat === 'endurance' || w.cat === 'recovery';

// ---- T2: off the bike to running ----
const T2_MAX = 1800;
const t2Seconds = t => (t.sec != null ? t.sec : (performance.now() - t.t0) * SPEED / 1000);
function startT2() {                                  // the moment a ride ends, on a day with a brick run still to do
  const brick = P.sessionsOn(WEEKS, todayIso(), plan).find(s => P.isBrick(s) && !plan.done[s.id]);
  if (brick) ui.t2 = { t0: performance.now(), sec: null, day: todayIso(), brickId: brick.id };
}
function stopT2() {
  const t = ui.t2;
  if (!t || t.sec != null) return;
  t.sec = Math.max(1, Math.round(t2Seconds(t)));
  if (t.sec > T2_MAX) { ui.t2 = null; return; }
  plan.t2[t.day] = t.sec; savePlan();
}
function t2Panel() {
  const t = ui.t2;
  if (!t) return '';
  const running = t.sec == null;
  return '<div class="panel t2" id="t2"><b class="t2-head">T2: off the bike to running</b><div class="t2-num" id="t2Clock">' + fmtClock(Math.floor(t2Seconds(t))) + '</div>' +
    (running ? '<p class="muted">Shoes ready next to the bike. Take your helmet off after you stop pedalling.' + (state.treadmill ? ' The clock also stops when the belt passes 3.0 mph.' : '') + '</p>' : '') +
    '<button class="btn primary big" data-act="t2-run">' + (running ? 'I’m running' : 'Open the brick run') + '</button></div>';
}
function t2Tick() {
  const t = ui.t2;
  if (!t || t.sec != null) return;
  if (t2Seconds(t) > T2_MAX) { ui.t2 = null; render(); return; }          // walked away: do not record it
  setText('t2Clock', fmtClock(Math.floor(t2Seconds(t))));
}
function t2Belt(mph) { if (mph > 3.0 && ui.t2 && ui.t2.sec == null) { stopT2(); render(); } }
const t2Times = upTo => Object.keys(plan.t2).filter(d => !upTo || d <= upTo).sort().map(d => ({ day: d, sec: plan.t2[d] }));
const t2Best = upTo => { const a = t2Times(upTo).map(x => x.sec); return a.length ? Math.min(...a) : null; };

// ---- Time away ----
function lastTrained() {
  const now = todayIso();
  const days = Object.values(plan.done).map(d => d.day || dayOfMs(d.at)).concat(ui.history.map(h => h.day || dayOfMs(h.startedAt))).filter(d => d <= now);
  return days.sort().pop() || null;
}
function awayInfo() {
  const at = P.where(today());
  if (at.before || at.after) return null;
  const last = lastTrained(), used = Object.keys(plan.done).length || ui.history.length || state.ftp;
  if (!last && !used) return null;                    // a brand new app has nothing to be away from
  const from = last || P.FIRST_DAY, now = todayIso(), days = P.idxOfIso(now) - P.idxOfIso(from);
  const info = P.timeAway(days, at.week, P.weekOfIso(from));
  if (!info) return null;
  info.last = from; info.week = at.week;
  info.answered = !!(plan.away && plan.away.last === from && P.idxOfIso(now) - P.idxOfIso(plan.away.at) < 7);
  return info;
}
const needsSheet = info => !!info && !info.answered && Object.keys(info.remap).length > 0;
function maybeAway() {                                // on opening
  if (state.screen === 'today' && !ui.sheet && needsSheet(awayInfo())) openSheet('away');
}
function awaySheet() {
  const info = awayInfo();
  if (!info) return '';
  return '<h2>You have been away ' + info.days + ' days.</h2><p>' + (info.kind === 'repeat'
    ? 'This week repeats week ' + info.src + '’s load, then you rejoin the plan.'
    : 'This week steps back to week ' + info.src + ', then you rejoin the plan over the following two weeks.') +
    '</p><p class="muted">Runs, rides and strength change. Dates, swims, the taper and race week stay put.</p><div class="stack">' +
    '<button class="btn primary wide" data-act="away-ease">Ease back in</button>' +
    '<button class="btn wide" data-act="away-carry">Carry on as planned</button></div>';
}
function answerAway(ease) {
  const info = awayInfo();
  if (info) {
    plan.remap = ease ? info.remap : {};
    plan.away = { last: info.last, at: todayIso(), days: info.days, choice: ease ? 'ease' : 'carry' };
    savePlan(); rebuild();
  }
  closeSheet(); render();
}
function awayLine() {
  const info = awayInfo();
  if (info && !info.answered && !Object.keys(info.remap).length)
    return '<div class="note" id="awayLine">You have been away ' + info.days + ' days. No catching up now: keep the next sessions easy.</div>';
  const src = plan.remap && plan.remap[curWeekNo()];
  return src ? '<div class="note" id="easing">Easing back in: this week’s runs, rides and strength come from week ' + src + '.</div>' : '';
}

// ---- Missed this week ----
function missedStrip() {
  const now = todayIso(), list = P.missed(WEEKS, now, plan);
  if (!list.length) return '';
  const rows = list.map(s => {
    const day = P.offerDay(WEEKS, s, now, plan, WK);
    const what = day === now ? 'Do today' : day ? 'Do tomorrow' : '';
    return '<div class="miss sp-' + s.type + '" data-id="' + s.id + '">' + sportTag(s) + '<div class="grow"><b>' + esc(s.title) + '</b><br><small class="muted">was ' +
      fmtIso(P.dateFor(s, plan)) + (day === now ? '' : day ? '. Today already has a hard session.' : '. No free day for a hard session: skip it.') + '</small></div>' +
      (what ? '<button class="btn" data-act="miss-do" data-id="' + s.id + '" data-day="' + day + '">' + what + '</button>' : '') +
      '<button class="btn" data-act="miss-skip" data-id="' + s.id + '">Skip</button></div>';
  }).join('');
  return '<div id="missed"><h3 style="margin-top:22px">Missed this week</h3>' + rows + '</div>';
}
function moveSession(id, day) {
  const s = findSession(id);
  if (!s) return;
  if (day === weekIso(s.week, s.dow)) delete plan.moves[id]; else plan.moves[id] = day;
  savePlan(); render();
}

// ---- Today: pace decision, this-week card, links ----
const RACE_FROM = 20;
function coachTop() {
  const at = P.where(today());
  if (at.before || at.after) return '';
  const locked = at.week < RACE_FROM;
  let h = '<div class="row links"><button class="btn small" data-act="week-open">This week</button>' +
    '<button class="btn small" data-act="go" data-to="race">Race plan' + (locked ? ' <span class="muted">(week ' + RACE_FROM + ')</span>' : '') + '</button></div>';
  h += awayLine();
  if (at.dow === 0 && gateEntry(at.week)) h += '<div class="note info" id="gateLine">' + esc(gateLine(at.week)) + '</div>';
  if (at.dow === 6 || (at.dow === 0 && at.week > 1)) {
    const week = at.dow === 0 ? at.week - 1 : at.week, sum = weekTotals(week);
    h += '<button class="panel wkcard" id="weekCard" data-act="week-open" data-week="' + week + '"><b>' + (at.dow === 0 ? 'Last week' : 'This week') + ' in review</b>' +
      '<span class="muted">' + sum.done + ' of ' + sum.planned + ' sessions done, ' + sum.doneMin + ' of about ' + sum.plannedMin + ' minutes. Tap to read.</span></button>';
  }
  return h;
}

// ---- Weekly review ----
function weekTotals(week) {
  const by = {};
  const total = { planned: 0, plannedMin: 0, done: 0, doneMin: 0 };
  for (let d = 0; d < 7; d++) for (const s of WEEKS.flatMap(w => w.days.flat()).filter(x => P.dateFor(x, plan) === weekIso(week, d))) {
    const k = planSport(s), row = by[k] || (by[k] = { planned: 0, plannedMin: 0, done: 0, doneMin: 0 }), done = plan.done[s.id];
    for (const t of [row, total]) {
      t.planned++; t.plannedMin += sessionMin(s);
      if (done) { t.done++; t.doneMin += done.mins || 0; }
    }
  }
  return Object.assign(total, { by });
}
function spark(points, digits, unit) {                // points: numbers, oldest first
  const W = 300, H = 56, lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1;
  const xy = points.map((v, i) => [(points.length === 1 ? W / 2 : 4 + i / (points.length - 1) * (W - 8)), hi === lo ? H / 2 : H - 6 - (v - lo) / span * (H - 12)]);
  const end = xy[xy.length - 1];
  return '<div class="spark"><span><small class="muted">first</small><b>' + points[0].toFixed(digits) + '</b></span>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Trend"><polyline fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" points="' +
    xy.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '"/><circle cx="' + end[0].toFixed(1) + '" cy="' + end[1].toFixed(1) + '" r="4.5" fill="var(--accent)"/></svg>' +
    '<span><small class="muted">latest</small><b>' + points[points.length - 1].toFixed(digits) + '</b></span></div><small class="muted">' + unit + '</small>';
}
function viewWeek() {
  const at = P.where(today()), now = at.before ? 1 : at.week;
  const week = clamp(ui.reviewWeek || now, 1, now), end = weekIso(week, 6);
  const panel = (id, title, body) => '<div class="panel rv" id="' + id + '"><h3>' + title + '</h3>' + body + '</div>';
  const empty = t => '<p class="muted">' + t + '</p>';
  const sum = weekTotals(week);
  const rows = ['Run', 'Bike', 'Strength', 'Swim', 'Race'].filter(k => sum.by[k]).map(k => '<tr><td>' + k + '</td><td>' + sum.by[k].done + ' of ' + sum.by[k].planned + '</td><td>' +
    sum.by[k].doneMin + ' of ' + sum.by[k].plannedMin + '</td></tr>').join('');
  const planned = panel('rvPlan', 'Planned and done', '<table class="rv-table"><tr><th></th><th>Sessions</th><th>Minutes</th></tr>' + rows +
    '<tr class="tot"><td>All</td><td>' + sum.done + ' of ' + sum.planned + '</td><td>' + sum.doneMin + ' of ' + sum.plannedMin + '</td></tr></table>');

  const next = P.STEP_WEEKS[curGate().released], line = gateLine(week);
  const pace = panel('rvPace', 'Easy run pace', '<div class="big-val">' + paceNow(week).toFixed(1) + ' mph</div><p>' +
    esc(line || (next ? 'No change this week. The next 0.2 step is due in week ' + Math.max(week + (week >= now ? 1 : 0), next + curGate().lag) + '.' : 'No more steps: this is the top pace of the plan.')) + '</p>' +
    '<p class="muted">Drift means your heart rate creeping up while the speed stays the same. You can override this with the easy speed buttons on any run page.</p>');

  const ftps = state.ftpHistory.filter(f => dayOfMs(f.at) <= end).slice(-5).reverse();
  const ftp = panel('rvFtp', 'FTP <span class="muted">(watts you can hold for about an hour)</span>', ftps.length
    ? '<ul class="plain">' + ftps.map(f => '<li><b>' + f.ftp + ' W</b> <span class="muted">' + fmtDay(f.at) + ', ' + (FTP_WORDS[f.kind] || f.kind) + '</span></li>').join('') + '</ul>'
    : empty('Your FTP and each change to it will show here after a Ramp Test.'));

  const old = ui.history.slice().reverse().filter(h => (h.day || dayOfMs(h.startedAt)) <= end);
  const runEff = old.filter(h => h.kind === 'run' && h.mpb != null && (h.runType === 'easy' || h.runType === 'long')).map(h => h.mpb);
  const rideEff = old.filter(h => h.kind !== 'run' && h.ef != null).map(h => h.ef);
  const eff = panel('rvRunEff', 'Run efficiency', runEff.length ? spark(runEff, 2, 'Metres per heartbeat on easy and long runs. Higher is better.')
    : empty('A line will show here after an easy run with heart rate.')) +
    panel('rvRideEff', 'Ride efficiency', rideEff.length ? spark(rideEff, 2, 'Watts per heartbeat on Endurance rides. Higher is better.')
      : empty('A line will show here after an Endurance ride with heart rate.'));

  const longs = old.filter(h => h.kind === 'run' && h.runType === 'long' && h.drift != null).slice(-3);
  const drift = panel('rvDrift', 'Long run heart-rate drift', longs.length
    ? '<ul class="plain">' + longs.map(h => '<li><b>' + h.drift.toFixed(1) + '%</b> <span class="muted">' + fmtDay(h.startedAt) + '</span></li>').join('') + '</ul><small class="muted">Under 5% is steady. Over 7% holds your pace.</small>'
    : empty('Your last three long runs with heart rate will show here.'));

  const changes = {};
  for (const c of plan.weightLog) if (c.day >= weekIso(week, 0) && c.day <= end) (changes[c.ex] = changes[c.ex] || { from: c.from }).to = c.to;
  const moved = Object.keys(changes).filter(k => changes[k].from !== changes[k].to && P.EX[k]);
  const str = panel('rvStr', 'Strength weights', moved.length ? '<ul class="plain">' + moved.map(k => '<li><b class="' + (changes[k].to > changes[k].from ? 'ok' : 'down') + '">' +
    (changes[k].to > changes[k].from ? '▲ Up' : '▼ Down') + '</b> ' + esc(P.EX[k].name) + ' <span class="muted">' + lbText(changes[k].from) + ' to ' + lbText(changes[k].to) + '</span></li>').join('') + '</ul>'
    : empty(plan.weightLog.length ? 'No weight went up or down this week.' : 'Weights that go up or down will show here after a strength session.'));

  const times = t2Times(end);
  const t2 = panel('rvT2', 'T2 practice <span class="muted">(bike to run)</span>', times.length
    ? '<div class="big-val">' + fmtClock(t2Best(end)) + ' <small class="muted">best</small></div><p class="muted">Last ' + Math.min(3, times.length) + ': ' +
      times.slice(-3).map(x => fmtClock(x.sec) + ' (' + fmtIso(x.day) + ')').join(', ') + '</p>'
    : empty('Your times will show here after a ride that is followed by a brick run.'));

  const focus = panel('rvNext', 'Next week', week < P.WEEKS_N ? '<p><b>Week ' + (week + 1) + ' · ' + esc(WEEKS[week].phase) + '.</b> ' + esc(WEEKS[week].focus) + '</p>' : '<p>The plan ends this week.</p>');

  return '<div class="screen stack" id="review"><div class="topbar"><button class="btn small" data-act="plan-home">‹ Today</button>' +
    '<div class="row"><button class="btn small" data-act="week-step" data-d="-1" aria-label="Week before"' + (week <= 1 ? ' disabled' : '') + '>‹</button>' +
    '<button class="btn small" data-act="week-step" data-d="1" aria-label="Week after"' + (week >= now ? ' disabled' : '') + '>›</button></div></div>' +
    '<div><h1>' + (week === now ? 'This week' : 'Week ' + week) + '</h1><div class="muted">Week ' + week + ' · ' + fmtIso(weekIso(week, 0)) + ' to ' + fmtIso(end) + '</div></div>' +
    '<div class="rv-grid">' + planned + pace + eff + drift + ftp + str + t2 + focus + '</div></div>';
}

// ---- Race plan ----
function racePlanNow() {
  const week = Math.max(RACE_FROM, curWeekNo());
  return C.racePlan({ ftp: state.ftp, steadyMph: P.steadyMph(curGate(), week, plan.easyMph), swim750Sec: plan.swim750 && plan.swim750.sec, t2Sec: t2Best() });
}
function viewRace() {
  const at = P.where(today()), top = '<div class="topbar"><button class="btn small" data-act="plan-home">‹ Today</button></div><h1>Race plan</h1>';
  if (!at.after && (at.before || at.week < RACE_FROM))
    return '<div class="screen stack" id="race">' + top + '<div class="panel"><h2>Unlocks ' + fmtPlanDay(P.dateOf(RACE_FROM, 0)) + ' (week ' + RACE_FROM + ').</h2>' +
      '<p class="muted">By then your FTP and run pace are close to race day, so the numbers will mean something.</p></div></div>';
  const r = racePlanNow();
  const panel = (id, title, big, lines) => '<div class="panel rv" id="' + id + '"><h3>' + title + '</h3>' + (big ? '<div class="big-val">' + big + '</div>' : '') + lines.map(l => '<p>' + l + '</p>').join('') + '</div>';
  const bike = panel('raceBike', 'Bike · 25 km', r.bike ? r.bike.lo + ' to ' + r.bike.hi + ' W' : '', r.bike
    ? ['About <b>' + fmtClock(r.bike.sec) + '</b> <span class="muted">est., flat road, no wind</span>', 'Hold the low end for the first 5 minutes.']
    : ['Do a Ramp Test to get your watts.']);
  const run = panel('raceRun', 'Run · 5 km', r.run.mph.toFixed(1) + ' mph', ['About <b>' + fmtClock(r.run.sec) + '</b> <span class="muted">est.</span>',
    'First half mile at ' + r.run.firstMph.toFixed(1) + '. Last mile: whatever is left.', '<span class="muted">This is a treadmill speed. Outdoors, run the same effort.</span>']);
  const swim = panel('raceSwim', 'Swim · 500 m', r.swim ? fmtClock(r.swim.sec) + ' <small class="muted">est.</small>' : '', ['Steady. Breathe every 2 or 3. Sight every 6 to 8 strokes.',
    r.swim ? '<span class="muted">Scaled from your 750 yard swim of ' + fmtClock(plan.swim750.sec) + '. Open water is usually slower.</span>'
      : '<span class="muted">Save your time after the 750 swim (week 22) to get an estimate here.</span>']);
  const trans = panel('raceT', 'Transitions', r.t2 != null ? fmtClock(r.t2) + ' <small class="muted">best T2</small>' : '',
    [r.t2 != null ? 'Helmet off after you rack the bike. Shoes, belt, go.' : '<span class="muted">Your best T2 shows here after a brick day.</span>']);
  const total = '<div class="panel" id="raceTotal"><h3>Estimated finish</h3>' + (r.total != null
    ? '<div class="big-val">' + fmtClock(r.total) + ' <small class="muted">estimate</small></div><p class="muted">Swim, bike, run and T2 added up. T1 (swim to bike) is not included. Wind, hills and open water will change it.</p>'
    : '<p class="muted">Shows once there is an FTP, a 750 swim time and a T2 time.</p>') + '</div>';
  return '<div class="screen stack" id="race">' + top + total + '<div class="rv-grid">' + swim + bike + run + trans + '</div></div>';
}

// ---- the 750 swim time, on that session's done screen ----
function swimTimeRow(g) {
  if (!g.session.timed750 || g.session.open) return '';
  if (g.swimSec == null) g.swimSec = (plan.swim750 && plan.swim750.sec) || 1020;
  const b = (d, label) => '<button class="btn" data-act="swim-step" data-d="' + d + '">' + label + '</button>';
  return '<div class="panel stack" id="swimTime"><b>Your time for the 750 <span class="muted">(optional, used in the race plan)</span></b><div class="stepper">' +
    b(-60, '−1 min') + b(-5, '−5 s') + '<div class="val" id="swimVal">' + fmtClock(g.swimSec) + '</div>' + b(5, '+5 s') + b(60, '+1 min') + '</div>' +
    '<button class="btn wide' + (g.swimSaved ? ' on' : '') + '" data-act="swim-save">' + (g.swimSaved ? 'Saved ✓' : 'Save this time') + '</button></div>';
}

const COACH_ACT = {
  feel: d => setFeel(d.v),
  'ceil-step': d => ceilStep(Number(d.d)),
  'ceil-on': () => { state.hrCeil.on = !easyCeiling().on; savePrefs(); render(); },
  erg: () => toggleErg(),
  't2-run': () => { const t = ui.t2; if (!t) return; stopT2(); ui.t2 = null; openSession(t.brickId); },
  'away-ease': () => answerAway(true),
  'away-carry': () => answerAway(false),
  'miss-do': d => moveSession(d.id, d.day),
  'miss-skip': d => { plan.skipped[d.id] = true; savePlan(); render(); },
  'week-open': d => { ui.reviewWeek = d.week ? Number(d.week) : null; go('week'); },
  'week-step': d => { const now = curWeekNo(); ui.reviewWeek = clamp((ui.reviewWeek || now) + Number(d.d), 1, now); render(); },
  'swim-step': d => { const g = ui.g; if (!g) return; g.swimSec = clamp(g.swimSec + Number(d.d), 300, 3600); g.swimSaved = false; render(); },
  'swim-save': () => { const g = ui.g; if (!g) return; plan.swim750 = { sec: g.swimSec, day: todayIso() }; g.swimSaved = true; savePlan(); render(); },
  'open-water': d => { if (d.v === '1') plan.openWater[d.id] = true; else delete plan.openWater[d.id]; savePlan(); rebuild(); render(); }
};
