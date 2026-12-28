// ERG app, part 3 of 4: the training plan screens (Today, session preview, guided player).
// The four parts are plain scripts loaded in order by index.html and share one top-level scope
// (app.js, views.js, plan-ui.js, main.js). Split only to keep each file small.
'use strict';

// ---------------------------------------------------------------------------
// Training plan (plan.js): Today screen, session preview, and the guided player
// for runs, strength, swims and race day. Bike sessions use the ride engine above.
// ---------------------------------------------------------------------------
const P = globalThis.PLAN;
const WEEKS = P.buildWeeks(WK);
const PLAN_KEY = 'erg.plan.v1';
const plan = { done: {}, weights: {}, easyMph: 5.0 };
function loadPlan() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null');
    if (!p) return;
    if (p.done && typeof p.done === 'object') plan.done = p.done;
    if (p.weights && typeof p.weights === 'object') plan.weights = p.weights;
    if (isFinite(p.easyMph) && p.easyMph >= 3 && p.easyMph <= 10) plan.easyMph = p.easyMph;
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
const TYPE_COL = { bike: 'var(--z2)', run: 'var(--z3)', strength: 'var(--z5)', swim: '#35b6c9', race: 'var(--z6)' };
const fmtPlanDay = d => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtPlanShort = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
function markDone(id, mins) { plan.done[id] = { at: Date.now(), mins: Math.round(mins || 0) }; savePlan(); }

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
  return '<div class="panel pl-card" style="border-left-color:' + TYPE_COL[s.type] + '"><div class="row between"><h2>' + esc(s.title) + '</h2>' +
    '<span class="muted" style="font-size:22px">' + (m ? m + ' min' : '') + (done ? ' · <b style="color:var(--z3)">Done ✓</b>' : '') + '</span></div>' +
    '<p class="muted">' + esc(s.blurb) + '</p>' +
    '<button class="btn ' + (big && !done ? 'big primary' : 'wide') + '" data-act="plan-open" data-id="' + s.id + '">' + (done ? 'Do it again' : 'Start') + '</button></div>';
}
function viewToday() {
  const at = P.where(today()), wkNow = WEEKS[at.week - 1];
  if (ui.planWeek == null) ui.planWeek = at.week;
  const wk = WEEKS[ui.planWeek - 1], toRace = P.daysToRace(today());
  let top;
  if (at.after) top = '<div class="panel"><h2>The plan is finished.</h2><p class="muted">Race day was June 13. Pick anything from the Library.</p></div>';
  else if (at.before) {
    top = '<div class="panel"><h2>Your plan starts ' + fmtPlanDay(P.dateOf(1, 0)) + '.</h2><p class="muted">' + at.daysToStart + (at.daysToStart === 1 ? ' day' : ' days') +
      ' from now. Nothing to do today. Monday’s first session is below if you want to look at it or start early.</p></div>' + wkNow.days[0].map(s => sessionCard(s, false)).join('');
  } else {
    const list = wkNow.days[at.dow], left = list.filter(s => !plan.done[s.id]);
    const missed = [];
    for (let d = 0; d < at.dow; d++) for (const s of wkNow.days[d]) if (!plan.done[s.id]) missed.push(s);
    let tomorrow = '';
    if (!left.length) {
      const nd = at.dow < 6 ? { w: at.week, d: at.dow + 1 } : at.week < P.WEEKS_N ? { w: at.week + 1, d: 0 } : null;
      const nl = nd ? WEEKS[nd.w - 1].days[nd.d] : [];
      tomorrow = '<div class="panel"><h2>' + (list.length ? 'Done for today.' : 'Rest day.') + '</h2><p class="muted">' +
        (list.length ? 'Nice work. ' : 'Nothing planned. Walk, stretch, or do nothing at all. ') +
        (nl.length ? 'Tomorrow: ' + esc(nl.map(s => s.title).join(', then ')) + '.' : nd ? 'Tomorrow is a rest day.' : '') + '</p></div>';
    }
    top = tomorrow + list.map((s, i) => sessionCard(s, s === left[0])).join('') +
      (missed.length ? '<h3 style="margin-top:22px">Earlier this week, not done yet</h3><p class="muted">Do one if you have time and energy. Otherwise let it go. Never double up hard days to catch up.</p><div class="list">' +
        missed.map(s => weekRow(s)).join('') + '</div>' : '');
  }
  const head = at.after ? '' : '<div class="row between" style="align-items:baseline"><h1 id="planHead">' + (at.before ? 'Starts ' + fmtPlanShort(P.dateOf(1, 0)) : fmtPlanDay(P.dateOf(at.week, at.dow))) + '</h1>' +
    '<span class="badge" id="planWeek" style="font-size:18px">Week ' + at.week + ' of ' + P.WEEKS_N + ' · ' + esc(wkNow.phase) + '</span></div>' +
    '<p class="muted" id="planFocus">' + toRace + ' days to the Pigman sprint. ' + esc(wkNow.focus) + '</p>';
  // the week list (any week can be browsed with the arrows)
  const days = wk.days.map((list, d) => {
    const isToday = !at.before && !at.after && ui.planWeek === at.week && d === at.dow;
    return '<div class="pl-day' + (isToday ? ' now' : '') + '"><div class="pl-date"><b>' + P.DOW[d] + '</b><br><small class="muted">' + fmtPlanShort(P.dateOf(wk.n, d)) + '</small></div><div class="grow">' +
      (list.length ? list.map(s => weekRow(s)).join('') : '<div class="muted" style="padding:18px 4px">Rest</div>') + '</div></div>';
  }).join('');
  const total = wk.days.reduce((a, l) => a + l.reduce((b, s) => b + sessionMin(s), 0), 0);
  return '<div class="screen stack"><div class="topbar"><h1 style="font-size:26px;margin:0" class="muted">ERG</h1><div class="row">' +
    '<button class="btn small" data-act="go" data-to="library">Library</button>' +
    '<button class="btn small" data-act="go" data-to="history">History</button>' +
    '<button class="btn small" data-act="go" data-to="settings">Settings</button>' +
    '<button class="btn small" data-act="go" data-to="connect">' + (state.trainer ? esc(state.trainer.name) : 'Connect') + '</button></div></div>' +
    head + top +
    '<div class="row between" style="margin-top:26px"><button class="btn small" data-act="plan-week" data-d="-1"' + (wk.n <= 1 ? ' disabled' : '') + '>‹</button>' +
    '<div style="text-align:center"><h2 style="margin:0">Week ' + wk.n + ' · ' + esc(wk.phase) + '</h2><small class="muted">' + fmtPlanShort(P.dateOf(wk.n, 0)) + ' – ' + fmtPlanShort(P.dateOf(wk.n, 6)) +
    ' · about ' + fmtHM(total * 60) + (wk.recovery ? ' · recovery week' : '') + '</small></div>' +
    '<button class="btn small" data-act="plan-week" data-d="1"' + (wk.n >= P.WEEKS_N ? ' disabled' : '') + '>›</button></div>' +
    '<div class="list">' + days + '</div>' +
    '<button class="btn wide" data-act="plan-ics">Add the whole plan to my calendar</button></div>';
}
function weekRow(s) {
  const done = plan.done[s.id], m = sessionMin(s);
  return '<button class="item" data-act="plan-open" data-id="' + s.id + '" style="border-left:6px solid ' + TYPE_COL[s.type] + '"><span><b>' + esc(s.title) + '</b></span>' +
    '<span class="muted" style="white-space:nowrap">' + (done ? '<b style="color:var(--z3)">✓</b> ' : '') + (m ? m + ' min' : '') + '</span></button>';
}

// ---- Session preview (everything except bike rides) ----
function outline(steps) {
  const rows = [];
  for (const s of steps) {
    let text;
    if (s.t === 'set') { if (s.setNo !== 1) continue; text = s.title + ': ' + s.sets + ' × ' + s.reps; }
    else if (s.t === 'felt') continue;
    else if (s.t === 'check') text = s.title + '. ' + s.sub;
    else { if (s.head === 'REST' || s.head === 'GET READY') continue; text = (s.head === 'HOLD' ? s.title + ': hold ' : s.title + ' ') + fmtClock(s.dur) + (s.mph ? ' @ ' + s.mph + ' mph' : ''); }
    const last = rows[rows.length - 1];
    if (last && last.text === text) last.n++; else rows.push({ text, n: 1 });
  }
  return rows.map(r => '<li>' + (r.n > 1 ? r.n + ' × ' : '') + esc(r.text) + '</li>').join('');
}
function figStrip(steps) {
  if (!globalThis.FIG) return '';
  const seen = [], cells = [];
  for (const st of steps) {
    if (st.t !== 'set' && st.head !== 'HOLD') continue;
    if (!st.fig || seen.includes(st.fig)) continue;
    seen.push(st.fig);
    cells.push('<div class="fg-cell">' + FIG.svg(st.fig) + '<b>' + esc(st.title.replace(/, (left|right) side$/, '')) + '</b></div>');
  }
  return cells.length ? '<div class="fg-strip">' + cells.join('') + '</div>' : '';
}
function viewSession() {
  const s = findSession(ui.planSession);
  if (!s) return viewToday();
  const steps = P.guided(s, plan), m = P.minutesOf(steps, s), done = plan.done[s.id];
  const speed = s.type === 'run' ? '<div class="panel stack"><div class="row between"><span><b>Your easy speed</b> <span class="muted">(a pace you can talk at)</span></span>' +
    '<span class="stepper"><button class="btn" data-act="plan-mph" data-d="-0.1">−</button><span class="val" id="easyMph" style="font-size:32px;min-width:120px">' + plan.easyMph.toFixed(1) +
    ' mph</span><button class="btn" data-act="plan-mph" data-d="0.1">+</button></span></div>' +
    '<div class="muted">Every speed in the run is worked out from this one. Set the treadmill to 1% incline. Too hard or too easy? Change it here and the whole plan follows.</div></div>' : '';
  const gear = s.type === 'strength' ? '<div class="note">You need: the SelectTech dumbbells, a band, a chair or couch, and floor space. The app counts your rest and remembers your weights.</div>' : '';
  return '<div class="screen stack"><div class="topbar"><button class="btn small" data-act="plan-home">‹ Today</button>' +
    '<span class="muted">' + fmtPlanDay(P.dateOf(s.week, s.dow)) + ' · week ' + s.week + '</span></div>' +
    '<div><h1>' + esc(s.title) + '</h1><div class="muted" style="font-size:22px">' + (m ? 'About ' + m + ' min' : '') + (done ? ' · done ' + fmtDay(done.at) : '') + '</div></div>' +
    '<p>' + esc(s.blurb) + '</p>' + gear + speed +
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
  ui.g = { session: s, steps, i: -1, left: 0, paused: false, elapsed: 0, beeped: 0, finished: false };
  ui.armed = null;
  unlockAudio(); acquireWake();
  lastTick = performance.now();
  state.screen = 'guide';
  enterStep(0);
}
function weightFor(exId) {
  const w = plan.weights[exId];
  return w && isFinite(w.w) ? w.w : (P.EX[exId].start || null);
}
function enterStep(i) {
  const g = ui.g;
  if (i >= g.steps.length) { finishGuide(true); return; }
  g.i = i;
  const st = g.steps[i];
  g.left = st.t === 'timed' ? st.dur : 0; g.beeped = 0;
  if (st.say) say(st.say);
  render();
}
function guideTick(dtSec) {
  const g = ui.g;
  if (!g || g.finished || g.paused) return;
  g.elapsed += dtSec;
  const st = g.steps[g.i];
  if (st.t !== 'timed') { updateGuide(); return; }
  g.left -= dtSec;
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
  state.screen = 'gdone'; render();
}
const TONE_COL = { rest: 'var(--z1)', easy: 'var(--z2)', work: 'var(--z4)', hard: 'var(--z6)' };
function nextUp(g) {
  for (let k = g.i + 1; k < g.steps.length; k++) {
    const n = g.steps[k];
    if (n.t === 'felt') continue;
    if (n.t === 'set') return 'Next: ' + n.title + (n.setNo > 1 ? ', set ' + n.setNo : ' · ' + n.sets + ' × ' + n.reps);
    if (n.t === 'check') return 'Next: ' + n.title;
    return 'Next: ' + n.title + ' ' + fmtClock(n.dur) + (n.mph ? ' @ ' + n.mph + ' mph' : '');
  }
  return 'Next: finished';
}
function viewGuide() {
  const g = ui.g;
  if (!g) return viewToday();
  const st = g.steps[g.i];
  let main, action;
  if (st.t === 'timed') {
    main = '<div class="g-head" style="color:' + TONE_COL[st.tone || 'easy'] + '">' + esc(st.head || '') + '</div>' +
      '<div class="g-num" id="gNum">' + fmtClock(Math.max(0, Math.ceil(g.left))) + '</div>' +
      '<div class="g-title">' + esc(st.title) + (st.mph ? ' · <b>' + st.mph.toFixed(1) + ' mph</b>' : '') + '</div>' +
      '<div class="g-sub">' + esc(st.sub || '') + '</div>';
    action = '<button class="btn' + (st.head === 'REST' ? ' primary' : '') + '" id="gGo" data-act="g-skip">' + (st.head === 'REST' ? 'Skip rest' : 'Skip') + '</button>';
  } else if (st.t === 'set') {
    const w = weightFor(st.ex), loaded = st.load === 'db1' || st.load === 'db2';
    main = '<div class="g-head" style="color:var(--z5)">SET ' + st.setNo + ' OF ' + st.sets + '</div>' +
      '<div class="g-title" style="font-size:clamp(30px,6vh,56px);font-weight:800">' + esc(st.title) + '</div>' +
      '<div class="g-reps">' + esc(st.reps) + '</div>' +
      (loaded ? '<div class="stepper" style="justify-content:center"><button class="btn" data-act="g-w" data-d="-1">−</button><span class="val" id="gW" style="min-width:200px;font-size:40px">' + w +
        ' lb</span><button class="btn" data-act="g-w" data-d="1">+</button></div><div class="muted">' + (st.load === 'db2' ? 'one dumbbell in each hand' : 'one dumbbell') +
        (plan.weights[st.ex] ? '' : ' · a starting guess, change it freely') + '</div>'
        : '<div class="muted" style="font-size:22px">' + (st.load === 'band' ? 'resistance band' : 'bodyweight') + '</div>') +
      '<ul class="g-cues">' + st.cues.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul>';
    action = '<button class="btn primary" id="gGo" data-act="g-next">Set done</button>';
  } else if (st.t === 'felt') {
    main = '<div class="g-head" style="color:var(--z5)">' + esc(st.title).toUpperCase() + '</div><div class="g-title" style="font-size:clamp(28px,5vh,48px)">How did ' + weightFor(st.ex) + ' lb feel?</div>' +
      '<div class="stack" style="width:100%;max-width:640px"><button class="btn wide" data-act="g-felt" data-v="1">Easy — go up next time</button>' +
      '<button class="btn wide primary" data-act="g-felt" data-v="0">About right</button>' +
      '<button class="btn wide" data-act="g-felt" data-v="-1">Too heavy — go down next time</button></div>';
    action = '<button class="btn" id="gGo" data-act="g-felt" data-v="0">Skip</button>';
  } else {
    main = '<div class="g-head" style="color:#35b6c9">' + esc(st.head || '') + '</div><div class="g-reps" style="font-size:clamp(44px,10vh,96px)">' + esc(st.title) + '</div>' +
      '<div class="g-sub" style="font-size:clamp(20px,3.4vh,30px)">' + esc(st.sub || '') + '</div>';
    action = '<button class="btn primary" id="gGo" data-act="g-next">Done</button>';
  }
  const fig = st.fig && globalThis.FIG ? FIG.svg(st.fig) : '';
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
function updateGuide() {
  const g = ui.g;
  if (!g || !$('guide')) return;
  setText('gClock', fmtClock(Math.floor(g.elapsed)));
  if (g.steps[g.i].t === 'timed') setText('gNum', fmtClock(Math.max(0, Math.ceil(g.left))));
}
function viewGuideDone() {
  const g = ui.g;
  if (!g) return viewToday();
  const at = P.where(today()), rest = at.before || at.after ? [] : WEEKS[at.week - 1].days[at.dow].filter(s => !plan.done[s.id]);
  return '<div class="screen stack"><h1>' + (g.counted ? 'Done.' : 'Stopped early.') + '</h1>' +
    '<div class="stats"><div class="stat"><small>Session</small><b style="font-size:22px">' + esc(g.session.title) + '</b></div>' +
    '<div class="stat"><small>Time</small><b>' + fmtClock(Math.floor(g.elapsed)) + '</b></div></div>' +
    '<p class="muted">' + (g.counted ? 'It is ticked off on your plan.' : 'Not ticked off, because less than most of it was done. Start it again any time, or mark it done from its page.') + '</p>' +
    (rest.length ? '<div class="panel"><b>Still on today’s list:</b> ' + esc(rest.map(s => s.title).join(', ')) + '</div>' : '') +
    '<button class="btn big primary" data-act="plan-home">Back to Today</button></div>';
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
  'plan-mph': d => { plan.easyMph = clamp(Math.round((plan.easyMph + Number(d.d)) * 10) / 10, 3, 10); savePlan(); for (const k of Object.keys(SESSION_MIN)) delete SESSION_MIN[k]; render(); },
  'plan-start': () => startGuide(ui.planSession),
  'plan-mark': () => { const s = findSession(ui.planSession); if (s) { markDone(s.id, sessionMin(s)); ui.planSession = null; go('today'); } },
  'plan-ics': () => saveTextFile(P.ics(WEEKS, sessionMin), 'pigman-training-plan.ics', 'text/calendar', 'Pigman training plan'),
  'g-next': () => { if (ui.g && !ui.g.finished) enterStep(ui.g.i + 1); },
  'g-skip': () => { if (ui.g && !ui.g.finished) enterStep(ui.g.i + 1); },
  'g-back': () => { const g = ui.g; if (!g || g.finished || !g.i) return; let k = g.i - 1; while (k > 0 && g.steps[k].t === 'felt') k--; enterStep(k); },
  'g-pause': () => { const g = ui.g; if (!g) return; g.paused = !g.paused; lastTick = performance.now(); if (g.paused) { try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } } render(); },
  'g-w': d => {
    const g = ui.g, st = g && g.steps[g.i];
    if (!st || st.t !== 'set') return;
    plan.weights[st.ex] = { w: P.nudge(weightFor(st.ex), Number(d.d)), at: Date.now() }; savePlan(); render();
  },
  'g-felt': d => {
    const g = ui.g, st = g && g.steps[g.i];
    if (!st || st.t !== 'felt') return;
    const v = Number(d.v), w = weightFor(st.ex), nw = v ? P.nudge(w, v) : w;
    plan.weights[st.ex] = { w: nw, at: Date.now() }; savePlan();
    if (nw !== w) toast(P.EX[st.ex].name + ': ' + nw + ' lb next time.', { ms: 3000 });
    enterStep(g.i + 1);
  },
  'g-end': () => { if (ui.armed === 'g-end') { ui.armed = null; finishGuide(false); } else arm('g-end'); }
};

