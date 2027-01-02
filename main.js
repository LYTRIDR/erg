// ERG app, part 5 of 5: click routing and start-up.
// The four parts are plain scripts loaded in order by index.html and share one top-level scope
// (app.js, views.js, plan-ui.js, coach-ui.js, main.js). Split only to keep each file small.
'use strict';

// ---- Click routing ----
const ACT = {
  go: d => go(d.to),
  open: d => { ui.workoutId = d.id; ui.scale = 1; ui.planSession = null; go('preview'); },
  cat: d => { ui.cat = d.v; render(); },
  dur: d => { ui.dur = ui.dur === d.v ? null : d.v; render(); },
  'pre-scale': d => { ui.scale = clamp(round2(ui.scale + Number(d.d)), 0.5, 1.5); render(); },
  start: () => startFlow(ui.workoutId),
  'no-trainer': () => useNoTrainer(),
  demo: () => useDemo(),
  'connect-trainer': () => connectTrainer(),
  'connect-hrm': () => connectHrm(),
  'connect-treadmill': () => connectTreadmill(),
  'demo-treadmill': () => useDemoTreadmill(),
  reconnect: d => {
    const dev = d.who === 'hrm' ? state.hrm : d.who === 'treadmill' ? state.treadmill : state.trainer;
    if (dev && dev.reconnect) { $('toast').hidden = true; dev.reconnect(); }
  },
  'sheet-close': () => closeSheet(),
  'sheet-ramp': () => { closeSheet(); ui.workoutId = 'ramp'; ui.scale = 1; go('preview'); },
  'sheet-hand': () => { ui.sheet = 'hand'; renderSheet(); },
  hand: d => { ui.handFtp = clamp(ui.handFtp + Number(d.d), 40, 700); renderSheet(); },
  'sheet-use': () => { setFtp(ui.handFtp, 'manual'); closeSheet(); startFlow(ui.workoutId); },
  pause: () => togglePause(),
  skip: () => skipSegment(),
  scale: d => adjustScale(Number(d.d)),
  grade: d => adjustGrade(Number(d.d)),
  end: () => { if (ui.armed === 'end') { ui.armed = null; finishRide(); } else arm('end'); },
  'dismiss-note': () => { ui.noteDismissed = true; savePrefs(); updateRide(); },
  'ftp-use': () => {
    const S = state.summary;
    if (!S || !S.proposal) return;
    setFtp(S.proposal.ftp, S.proposal.kind); S.handled = true;
    toast('FTP is now ' + state.ftp + '.'); render();
  },
  'ftp-keep': () => { if (state.summary) state.summary.handled = true; render(); },
  export: () => exportTcx(),
  done: () => { const home = ui.planSession ? 'today' : HOME; ui.planSession = null; go(home); },
  'open-ride': d => openRide(Number(d.id)),
  delete: () => { if (ui.armed === 'delete') { ui.armed = null; deleteRide(); } else arm('delete'); },
  toggle: d => { state.settings[d.k] = !state.settings[d.k]; savePrefs(); render(); },
  'ftp-step': d => { setFtp((state.ftp || 200) + Number(d.d), 'manual'); render(); },
  clear: () => {
    if (ui.armed !== 'clear') { arm('clear'); return; }
    ui.armed = null;
    RideStore.clear().catch(() => {}).then(refreshHistory).then(() => { toast('Ride history cleared.'); render(); });
  }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { try { fn(el.dataset, el); } catch (err) { console.error(err); } }
});

Object.assign(ACT, PLAN_ACT, COACH_ACT);
const VIEWS = { today: viewToday, session: viewSession, guide: viewGuide, gdone: viewGuideDone, connect: viewConnect, library: viewLibrary, preview: viewPreview, ride: viewRide, summary: viewSummary, history: viewHistory, settings: viewSettings, week: viewWeek, race: viewRace };

// ---------------------------------------------------------------------------
// Start up, and the test hooks (present only with ?sim=1 or ?speed=)
// ---------------------------------------------------------------------------
loadPrefs();
loadPlan();
rebuild();
if (HOME === 'today') state.screen = 'today';
render();
refreshHistory().then(() => {
  advanceGate();                                      // needs the saved runs
  ui.ready = true;
  if (state.screen === 'library' || state.screen === 'today') render();
  maybeAway();
});
// The iPad keeps the page open for days, so "on opening" also means coming back to it.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || (state.screen !== 'today' && state.screen !== 'library')) return;
  refreshHistory().then(() => { advanceGate(); render(); maybeAway(); });
});

if (TESTING) {
  window.__erg = {
    state, ui, belt, core: C, spoken: testLog.spoken, testLog, plan, PLAN: P,
    get WEEKS() { return WEEKS; },
    setHr(bpm) { testHr = bpm; },
    away: () => awayInfo(), gate: () => curGate(), racePlan: () => racePlanNow(), missed: () => P.missed(WEEKS, todayIso(), plan).map(s => s.id),
    startWorkout(id) { ui.workoutId = id; ui.scale = 1; if (!state.trainer) useDemo(); startFlow(id); return !!(state.ride && state.ride.workout.id === id && !state.ride.finished); },
    getSamples() { return state.ride ? state.ride.samples : []; },
    finish() { finishRide(); }
  };
}
