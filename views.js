// ERG app, part 2 of 5: the ride screens (connect, library, preview, ride, summary, history, settings).
// The four parts are plain scripts loaded in order by index.html and share one top-level scope
// (app.js, views.js, plan-ui.js, coach-ui.js, main.js). Split only to keep each file small.
'use strict';

// ---------------------------------------------------------------------------
// Views. Each screen is a function returning HTML; buttons carry data-act and one
// delegated click handler (bottom of the file) routes them. No text inputs anywhere.
// ---------------------------------------------------------------------------
const FLAT = {};                                   // workout id -> flattened plan (IF/TSS do not depend on FTP)
for (const w of WK) FLAT[w.id] = flattenWorkout(w, null);

let shownScreen = null;
function render() {
  const y = window.scrollY;
  document.body.classList.toggle('riding', state.screen === 'ride' || state.screen === 'guide');
  $('screen').innerHTML = VIEWS[state.screen]();
  if (state.screen !== shownScreen) window.scrollTo(0, 0); else window.scrollTo(0, y);
  shownScreen = state.screen;
  if (state.screen === 'ride') { ui.profSig = null; updateRide(); }
  renderSheet();
}
function go(screen) { ui.armed = null; state.screen = screen; render(); }
const refresh = () => (state.screen === 'ride' ? updateRide() : render());   // the guide screen re-renders whole
let armTimer = null;
function arm(key) {                                // two-tap confirm: first tap arms for 4 seconds
  ui.armed = key; clearTimeout(armTimer);
  armTimer = setTimeout(() => { if (ui.armed === key) { ui.armed = null; refresh(); } }, 4000);
  refresh();
}

// ---- sheets (Set FTP first / set by hand) ----
function openSheet(kind) { ui.sheet = kind; if (kind === 'needftp') ui.handFtp = 200; renderSheet(); }
function closeSheet() { ui.sheet = null; renderSheet(); }
function renderSheet() {
  const el = $('sheet');
  if (!ui.sheet) { el.hidden = true; el.innerHTML = ''; return; }
  let h = '';
  if (ui.sheet === 'needftp') {
    h = '<h2>Set FTP first</h2><p class="muted">Every workout is a percentage of your FTP.</p><div class="stack">' +
      '<button class="btn primary wide" data-act="sheet-ramp">Ramp Test</button>' +
      '<button class="btn wide" data-act="sheet-hand">Set it by hand</button>' +
      '<button class="btn link wide" data-act="sheet-close">Cancel</button></div>';
  } else if (ui.sheet === 'hand') {
    h = '<h2>Set FTP</h2><div class="stack"><div class="stepper">' +
      [-10, -1].map(d => '<button class="btn" data-act="hand" data-d="' + d + '">−' + (-d) + '</button>').join('') +
      '<div class="val">' + ui.handFtp + '</div>' +
      [1, 10].map(d => '<button class="btn" data-act="hand" data-d="' + d + '">+' + d + '</button>').join('') + '</div>' +
      '<button class="btn primary wide" data-act="sheet-use">Use ' + ui.handFtp + '</button>' +
      '<button class="btn link wide" data-act="sheet-close">Cancel</button></div>';
  } else if (ui.sheet === 'away') h = awaySheet();
  el.innerHTML = '<div class="box">' + h + '</div>';
  el.hidden = false;
}

// ---- profile drawing: bars coloured by zone, height by percent of FTP ----
function profileSVG(segments, o) {
  o = o || {};
  const total = segments.reduce((a, s) => Math.max(a, s.start + s.dur), 0) || 1;
  const W = 1000, H = 100;
  const peak = o.ymax || Math.max(1, ...segments.map(s => Math.max(s.from, s.to))) * 1.08;
  const y = p => (H - Math.min(1, p / peak) * (H - 4)).toFixed(1);
  const x = t => (t / total * W).toFixed(1);
  const bars = segments.map(s => {
    const col = s.kind === 'free' ? '#5a6672' : zoneOf((s.from + s.to) / 2).color;
    const x0 = x(s.start), x1 = x(s.start + s.dur);
    return '<polygon points="' + x0 + ',' + H + ' ' + x0 + ',' + y(s.from) + ' ' + x1 + ',' + y(s.to) + ' ' + x1 + ',' + H +
      '" fill="' + col + '" stroke="#0e1115" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
  }).join('');
  const cursor = o.cursor ? '<rect id="cursor" x="0" y="0" width="6" height="' + H + '" fill="#fff"/>' : '';
  return '<svg class="prof' + (o.big ? ' big' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' + bars + cursor + '</svg>';
}

// ---- Connect ----
const tmToggle = () => {
  if (!state.treadmill || !state.treadmill.canSetSpeed) return '';
  const on = state.settings.tmControl;
  return '<button class="btn wide' + (on ? ' on' : '') + '" data-act="toggle" data-k="tmControl" aria-pressed="' + on + '" style="justify-content:space-between">' +
    '<span>Let the app set treadmill speed</span><b>' + (on ? 'On' : 'Off') + '</b></button>' +
    '<div class="muted">When on, a run shows a “Set speed” button at each block. The belt changes only when you tap it. The app never starts or stops the belt.</div>';
};
function viewConnect() {
  const t = state.trainer, tm = state.treadmill;
  const ps = ui.planSession && findSession(ui.planSession);
  const back = ps ? (ps.type === 'bike' ? 'preview' : 'session') : HOME;
  const note = !HAS_BT && !SIM
    ? '<div class="note">This browser can’t do Bluetooth. On iPad use the free Bluefy browser; on a computer use Chrome or Edge.</div>' : '';
  return '<div class="screen stack"><h1>ERG</h1>' +
    '<p class="muted">Turn the trainer on and close the Wahoo app and Zwift first.</p>' + note +
    (SIM ? '<button class="btn big primary" data-act="demo">Demo trainer</button>' : '') +
    '<button class="btn big' + (SIM ? '' : ' primary') + '" data-act="connect-trainer"' + (HAS_BT ? '' : ' disabled') + '>Connect Trainer</button>' +
    '<button class="btn wide" data-act="connect-hrm"' + (HAS_BT ? '' : ' disabled') + '>Connect Heart Rate (optional)</button>' +
    (SIM ? '<button class="btn wide" data-act="demo-treadmill">Demo treadmill</button>' : '') +
    '<button class="btn wide" data-act="connect-treadmill"' + (HAS_BT ? '' : ' disabled') + '>Connect Treadmill (optional)</button>' +
    '<div class="status" id="status">' + esc(state.status) + '</div>' +
    (t ? '<div class="panel"><b>Trainer:</b> <span id="trainerName">' + esc(t.name) + '</span>' +
         (state.hrm ? '<br><b>Heart rate:</b> ' + esc(state.hrm.name) : '') + '</div>' : '') +
    (tm ? '<div class="panel stack"><div><b>Treadmill:</b> <span id="treadmillName">' + esc(tm.name) + '</span></div>' + (state.status === treadmillLine(tm) ? '' : '<div id="treadmillLine">' + esc(treadmillLine(tm)) + '</div>') + tmToggle() + '</div>' : '') +
    '<button class="btn wide primary" data-act="go" data-to="' + back + '">Continue</button></div>';
}

// ---- Library ----
const DUR_CHIPS = [['le30', '≤30'], ['45', '45'], ['60', '60'], ['75', '75+']];
const durBucket = sec => { const m = sec / 60; return m <= 30 ? 'le30' : m <= 52 ? '45' : m <= 67 ? '60' : '75'; };
const isRampWk = w => FLAT[w.id].kind === 'ramp';
function suggestedId() {
  const hist = ui.history.filter(h => h.kind !== 'run'), s = state.ftpSource;
  const dates = hist.filter(h => h.cat === 'test').map(h => h.startedAt);
  if (s && (s.kind === 'ramp' || s.kind === '20min')) dates.push(s.date);
  return C.suggestWorkoutId({ ftp: state.ftp, lastTestAt: dates.length ? Math.max(...dates) : null,
    lastCat: hist[0] ? hist[0].cat : null, rideCount: hist.length, now: Date.now() });
}
function wkMeta(w) {
  const f = FLAT[w.id], ok = state.ftp && !isRampWk(w);
  return '<span><b>' + (isRampWk(w) ? '15–25 min' : fmtHM(f.duration)) + '</b></span>' +
    '<span>IF <b>' + (ok ? f.ifEstimate.toFixed(2) : '—') + '</b></span>' +
    '<span>TSS <b>' + (ok ? Math.round(f.tssEstimate) : '—') + '</b></span>';
}
function viewLibrary() {
  const sug = suggestedId();
  const list = WK.filter(w => (ui.cat === 'all' || w.cat === ui.cat) && (!ui.dur || durBucket(FLAT[w.id].duration) === ui.dur));
  const chip = (act, v, label, on) => '<button class="chip' + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + esc(label) + '</button>';
  const cards = list.map(w =>
    '<button class="wk" data-act="open" data-id="' + w.id + '">' +
    (w.id === sug ? '<span class="badge sug">Suggested</span>' : '') +
    '<h3>' + esc(w.name) + '</h3><div class="meta">' + wkMeta(w) + '</div><p>' + esc(w.desc) + '</p>' +
    profileSVG(FLAT[w.id].segments, { ymax: 1.6 }) + '</button>').join('');
  return '<div class="screen"><div class="topbar"><h1>ERG</h1><div class="row">' +
    '<button class="btn small" data-act="plan-home">Today</button>' +
    '<button class="btn small" data-act="go" data-to="history">History</button>' +
    '<button class="btn small" data-act="go" data-to="settings">Settings</button>' +
    '<button class="btn small" data-act="go" data-to="connect">' + (state.trainer ? esc(state.trainer.name) : 'Connect') + '</button></div></div>' +
    '<button class="btn link" id="ftpLine" data-act="go" data-to="settings" style="font-size:22px;min-height:48px">' + esc(ftpLine()) + '</button>' +
    '<div class="chips">' + chip('cat', 'all', 'All', ui.cat === 'all') + CATS.map(c => chip('cat', c[0], c[1], ui.cat === c[0])).join('') + '</div>' +
    '<div class="chips">' + DUR_CHIPS.map(c => chip('dur', c[0], c[1], ui.dur === c[0])).join('') + '</div>' +
    '<div class="cards">' + (cards || '<p class="muted">No workouts match those filters.</p>') + '</div></div>';
}

// ---- Preview ----
function viewPreview() {
  const w = WK.find(x => x.id === ui.workoutId), f = FLAT[w.id], ramp = isRampWk(w);
  const steps = C.describeWorkout(w, state.ftp).map(l => '<li>' + esc(l) + '</li>').join('');
  const stepper = ramp ? '' : '<div class="panel row between"><span><b>Intensity</b> <span class="muted">(you can change it during the ride too)</span></span>' +
    '<span class="stepper"><button class="btn" data-act="pre-scale" data-d="-0.05">−5%</button><span class="val" style="font-size:32px;min-width:90px">' +
    Math.round(ui.scale * 100) + '%</span><button class="btn" data-act="pre-scale" data-d="0.05">+5%</button></span></div>';
  const start = state.trainer
    ? '<button class="btn big primary" data-act="start">Start</button>'
    : '<button class="btn big" disabled>Start</button><p class="status">Connect a trainer first.</p>' +
      '<button class="btn wide" data-act="go" data-to="connect">Connect trainer</button>' +
      (SIM ? '' : '<button class="btn link" data-act="no-trainer" style="min-height:64px;font-size:16px">Ride without trainer</button>');
  const ps = ui.planSession && findSession(ui.planSession);
  const inPlan = ps && ps.workoutId === w.id;
  return '<div class="screen stack"><div class="topbar">' + (inPlan ? '<button class="btn small" data-act="plan-home">‹ Today</button>'
    : '<button class="btn small" data-act="go" data-to="library">‹ Library</button>') +
    '<span class="muted">' + esc(ftpLine()) + '</span></div>' +
    (inPlan ? '<div class="note">' + esc(planDateText(ps) + ' · week ' + ps.week + '. ' + (ps.blurb !== w.desc ? ps.blurb : 'Today’s ride from your plan.')) + '</div>' : '') +
    '<div><h1>' + esc(w.name) + '</h1><div class="row muted" style="font-size:22px"><span><b style="color:var(--text)">' +
    (ramp ? '15–25 min' : fmtHM(f.duration)) + '</b></span>' +
    (ramp ? '' : '<span>IF <b style="color:var(--text)">' + (state.ftp ? f.ifEstimate.toFixed(2) : '—') + '</b></span><span>TSS <b style="color:var(--text)">' +
      (state.ftp ? Math.round(f.tssEstimate) : '—') + '</b></span>') + '</div></div>' +
    (inPlan && ps.blurb !== w.desc ? '' : '<p>' + esc(w.desc) + '</p>') + profileSVG(f.segments, { big: true }) +
    '<ol class="steps">' + steps + '</ol>' + stepper + start + '</div>';
}

// ---- Ride: markup is built once; updateRide() only changes text and attributes ----
function viewRide() {
  return '<section class="ride" id="ride">' +
    '<div class="r-top"><span class="name" id="rName"></span><span class="clock" id="rClock"></span><span class="badge" id="rBadge"></span></div>' +
    '<div class="r-main"><div class="r-card"><div class="lbl" id="lT">TARGET</div><div class="num" id="vT">—</div></div>' +
    // Dial: outer ring = power (the white line at the top is the target, the ring is full scale at 2x target),
    // inner ring = cadence (0-120 rpm, the brighter stretch of track is 80-100).
    '<div class="r-card dial"><svg id="dial" viewBox="0 0 400 400" role="img" aria-label="Power and cadence dial">' +
    '<path class="trk" d="M 75.55 324.45 A 176 176 0 1 1 324.45 324.45" stroke-width="30"/><path class="trk" d="M 101.01 298.99 A 140 140 0 1 1 298.99 298.99" stroke-width="14"/>' +
    '<path class="band" d="M 101.01 298.99 A 140 140 0 1 1 298.99 298.99" pathLength="100" stroke-width="14" stroke-dasharray="0 66.7 16.6 100"/>' +
    '<path class="arc" id="dP" d="M 75.55 324.45 A 176 176 0 1 1 324.45 324.45" pathLength="100" stroke-width="30" stroke-dasharray="0 100"/>' +
    '<path class="arc" id="dC" d="M 101.01 298.99 A 140 140 0 1 1 298.99 298.99" pathLength="100" stroke-width="14" stroke-dasharray="0 100"/>' +
    '<line id="dT" x1="200" y1="4" x2="200" y2="46"/>' +
    '<text id="vP" x="200" y="212" font-size="100">—</text><text class="u" x="200" y="244">WATTS</text>' +
    '<text id="vC" x="200" y="302" font-size="44">—</text><text class="u" x="200" y="326">RPM</text>' +
    '</svg></div></div>' +
    '<div class="r-sub"><div><span class="lbl">HEART RATE</span><b id="vH">—</b> <small>bpm</small></div>' +
    '<div class="quiet"><span class="lbl">DISTANCE</span><span id="vD">0.00</span> <small>mi</small></div></div>' +
    '<div class="r-int"><div class="t" id="vS">0:00</div><div class="n" id="vN"></div></div>' +
    '<div class="r-prof" id="rProf"></div>' +
    '<div class="r-btns" id="rBtns"><button class="btn" id="bPause" data-act="pause">Pause</button>' +
    '<button class="btn" id="bSkip" data-act="skip">Skip</button>' +
    '<button class="btn" id="bM" data-act="scale" data-d="-0.05">−5%</button>' +
    '<button class="btn" id="bP" data-act="scale" data-d="0.05">+5%</button>' +
    '<button class="btn" id="bErg" data-act="erg">ERG On</button>' +
    '<button class="btn" id="bEnd" data-act="end">End</button></div>' +
    '<div class="r-note note" id="rNote" hidden><span>Set Auto-Lock to Never in iPad Settings so the screen stays on</span>' +
    '<button class="btn small" data-act="dismiss-note">OK</button></div></section>';
}
const setText = (id, t) => { const el = $(id); if (el && el.textContent !== String(t)) el.textContent = t; };

function nextLabel(r, seg) {
  const n = r.segments[seg.idx + 1];
  if (!n) return 'Next: finish';
  const f = (r.ftp || 100) * r.scale, d = fmtClock(n.dur);
  if (n.kind === 'free') return 'Next: ' + d + ' free ride';
  if (n.rest) return 'Next: ' + d + ' easy';
  if (n.kind === 'ramp') return 'Next: ' + d + ' ' + Math.round(n.from * f) + '–' + Math.round(n.to * f) + ' W';
  return 'Next: ' + d + ' @ ' + Math.round(n.from * f) + ' W';
}

function updateRide() {
  const r = state.ride;
  if (!r || !$('ride')) return;
  const seg = r.segments[Math.max(0, r.segIndex)];
  const isRamp = seg.kind === 'ramptest', isFree = seg.kind === 'free', L = state.live;
  const ftp = r.ftp || state.ftp || 0;
  const target = isFree ? null : targetAt(r.segments, Math.max(0, r.lastSec), r.ftp || 100, r.scale);
  const zoneCol = target != null && ftp ? zoneOf(target / ftp).color : 'var(--text)';
  const p = avg3();
  const near = target != null && p != null && Math.abs(p - target) <= 0.05 * target;

  setText('rName', r.workout.name + (r.paused ? ' · PAUSED' : ''));
  setText('rClock', fmtClock(Math.floor(r.elapsed)) + (isRamp ? '' : ' / ' + fmtClock(r.duration)));
  const badge = $('rBadge');
  badge.hidden = isRamp;
  const grades = isFree || !r.erg;                        // the two middle buttons change the grade
  setText('rBadge', !r.erg ? 'ERG Off · Grade ' + r.grade.toFixed(1) + '%' : isFree ? 'Grade ' + r.grade.toFixed(1) + '%' : Math.round(r.scale * 100) + '%');
  badge.classList.toggle('off', !r.erg);
  setText('lT', r.erg || isFree ? 'TARGET' : 'TARGET · USE YOUR GEARS');
  setText('vT', target == null ? '—' : target); $('vT').style.color = zoneCol;
  setText('vP', p == null ? '—' : Math.round(p)); $('vP').style.fill = near ? zoneCol : 'var(--text)';
  const cad = ageOf(L.lastDataAt) <= 3 && L.cadence != null ? L.cadence : null;
  setText('vC', cad == null ? '—' : Math.round(cad));
  // dial: power ring is full at 2x target, so the target line always sits at the top
  const full = target != null ? 2 * target : (ftp ? 2 * ftp : 400);
  const ratio = target != null && p != null && target > 0 ? p / target : null;
  const effort = ratio == null ? (p != null && ftp ? zoneOf(p / ftp).color : 'var(--accent)')
    : ratio < 0.95 ? 'var(--z2)' : ratio <= 1.05 ? 'var(--z3)' : ratio <= 1.15 ? 'var(--z4)' : 'var(--z6)';
  const dP = $('dP'), dC = $('dC');
  dP.setAttribute('stroke-dasharray', (p == null ? 0 : clamp(p / full, 0, 1) * 100).toFixed(1) + ' 100'); dP.style.stroke = effort;
  dC.setAttribute('stroke-dasharray', (cad == null ? 0 : clamp(cad / 120, 0, 1) * 100).toFixed(1) + ' 100');
  $('dT').style.visibility = target == null ? 'hidden' : 'visible';
  setText('vD', (r.dist / 1609.344).toFixed(2));
  setText('vH', ageOf(L.hrAt) <= 3 && L.hr != null ? Math.round(L.hr) : '—');

  let remaining, next;
  if (isRamp) {                                          // time to the next 20 W step
    const t = r.elapsed - seg.start, k = Math.floor(t / 60);
    remaining = Math.ceil(60 - (t - k * 60));
    next = 'Next step: ' + C.rampTestTargetAt((k + 1) * 60) + ' W';
  } else {
    remaining = Math.max(0, Math.ceil(seg.start + seg.dur - r.elapsed));
    next = nextLabel(r, seg);
  }
  setText('vS', fmtClock(remaining));
  setText('vN', (isFree ? 'Average ' + (r.segN ? Math.round(r.segSum / r.segN) : '—') + ' W · ' : '') + next);

  // buttons change with the segment type
  setText('bPause', r.paused ? 'Resume' : 'Pause');
  setText('bSkip', isRamp ? 'I’m done' : 'Skip');
  $('bSkip').disabled = !isRamp && seg.idx >= r.segments.length - 1;
  const bm = $('bM'), bp = $('bP');
  bm.style.visibility = bp.style.visibility = isRamp ? 'hidden' : 'visible';
  bm.dataset.act = bp.dataset.act = grades ? 'grade' : 'scale';
  bm.dataset.d = grades ? '-0.5' : '-0.05'; bp.dataset.d = grades ? '0.5' : '0.05';
  setText('bM', grades ? 'Grade −0.5' : '−5%'); setText('bP', grades ? 'Grade +0.5' : '+5%');
  const be = $('bErg'), noErg = isRamp || r.kind === 'free';
  be.hidden = noErg; be.classList.toggle('ergoff', !r.erg); setText('bErg', r.erg ? 'ERG On' : 'ERG Off');
  $('rBtns').classList.toggle('six', !noErg);
  setText('bEnd', ui.armed === 'end' ? 'End ride?' : 'End'); $('bEnd').classList.toggle('armed', ui.armed === 'end');
  $('rNote').hidden = !(ui.noWake && !ui.noteDismissed && state.settings.keepAwake);

  // profile along the bottom, with the progress cursor
  const sig = r.segments.length + ':' + r.duration;
  if (ui.profSig !== sig) { $('rProf').innerHTML = profileSVG(r.segments, { cursor: true }); ui.profSig = sig; }
  const cur = $('cursor');
  if (cur) cur.setAttribute('x', Math.min(994, Math.max(0, r.elapsed / r.duration * 1000)).toFixed(1));
}

// ---- Summary (used for a ride just finished, and for rides opened from History) ----
function movingAvg(a, w) {
  const out = []; let sum = 0;
  for (let i = 0; i < a.length; i++) { sum += a[i]; if (i >= w) sum -= a[i - w]; out.push(sum / Math.min(w, i + 1)); }
  return out;
}
function powerChart(rec, samples) {
  const n = samples.length;
  if (n < 2) return '';
  const W = 1000, H = 300, padL = 50, padB = 24, plotW = W - padL - 8, plotH = H - padB - 10;
  const total = Math.max(n, ...rec.segments.map(s => s.start + s.dur));
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, s.power || 0, s.target || 0);
  const maxW = Math.max(150, Math.ceil(peak * 1.1 / 50) * 50), gridStep = maxW > 400 ? 100 : 50;
  const x = t => (padL + t / total * plotW).toFixed(1), y = w => (10 + plotH - Math.min(w, maxW) / maxW * plotH).toFixed(1);
  let g = '';
  for (let w = 0; w <= maxW; w += gridStep) {
    g += '<line x1="' + padL + '" x2="' + (W - 8) + '" y1="' + y(w) + '" y2="' + y(w) + '" stroke="#252c34"/>' +
         '<text x="' + (padL - 6) + '" y="' + (Number(y(w)) + 5) + '" fill="#8a94a0" font-size="14" text-anchor="end">' + w + '</text>';
  }
  const tickEvery = total > 1800 ? 600 : 300;
  for (let t = 0; t <= total; t += tickEvery) {
    g += '<text x="' + x(t) + '" y="' + (H - 6) + '" fill="#8a94a0" font-size="14" text-anchor="middle">' + Math.round(t / 60) + ' min</text>';
  }
  let plan = '';                                                  // planned profile behind the lines
  if (rec.ftp) for (const s of rec.segments) {
    if (s.kind === 'free' || s.kind === 'ramptest') continue;
    plan += '<polygon points="' + x(s.start) + ',' + y(0) + ' ' + x(s.start) + ',' + y(s.from * rec.ftp) + ' ' + x(s.start + s.dur) + ',' + y(s.to * rec.ftp) +
            ' ' + x(s.start + s.dur) + ',' + y(0) + '" fill="' + zoneOf((s.from + s.to) / 2).color + '" opacity=".28"/>';
  }
  const stride = Math.max(1, Math.floor(n / 600));
  const line = (vals, color, width) => {                           // null breaks the line
    let d = '', pen = false;
    for (let i = 0; i < n; i += stride) {
      if (vals[i] == null) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + x(samples[i].t != null ? samples[i].t : i) + ' ' + y(vals[i]); pen = true;
    }
    return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linejoin="round"/>';
  };
  const power = movingAvg(samples.map(s => s.power || 0), 10);
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Power against target">' + g + plan +
    line(samples.map(s => s.target), '#8a94a0', 2) + line(power, '#ffffff', 2.5) +
    '<text x="' + (W - 12) + '" y="22" fill="#fff" font-size="15" text-anchor="end">power (10 s avg)</text>' +
    '<text x="' + (W - 12) + '" y="42" fill="#8a94a0" font-size="15" text-anchor="end">target</text></svg>';
}

function runChart(samples) {                       // target (dashed) against actual belt speed
  if (!samples.length) return '';
  const W = 1000, H = 240, n = samples.length, top = Math.ceil(Math.max(...samples.map(s => Math.max(s.target || 0, s.mph || 0))) + 1);
  const pts = key => samples.map((s, i) => (s[key] == null ? null : (i / Math.max(1, n - 1) * W).toFixed(1) + ',' + (H - s[key] / top * H).toFixed(1))).filter(Boolean).join(' ');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Speed against target">' +
    '<polyline fill="none" stroke="#8a94a0" stroke-width="3" stroke-dasharray="8 8" points="' + pts('target') + '"/>' +
    '<polyline fill="none" stroke="var(--z3)" stroke-width="4" points="' + pts('mph') + '"/></svg>';
}
function viewRunSummary(S) {
  const rec = S.rec, m = rec.m;
  const cells = [['Duration', fmtClock(rec.duration)], ['Distance', miles(rec.dist) + ' mi' + (rec.est ? ' est.' : '')],
    ['Avg target', m.avgTarget.toFixed(1) + ' mph'], ['Avg belt', m.avgMph == null ? '—' : m.avgMph.toFixed(1) + ' mph'], ['Avg HR', show(m.avgHr, ' bpm')], ['Max HR', show(m.maxHr, ' bpm')]]
    .map(c => '<div class="stat"><small>' + c[0] + '</small><b>' + c[1] + '</b></div>').join('');
  return '<div class="screen stack"><div><h1>' + esc(rec.name) + '</h1><div class="muted">' + fmtDateTime(rec.startedAt) + '</div></div>' +
    (rec.feel ? '<div class="muted">Felt: ' + FEELS.find(f => f[0] === rec.feel)[1] + '</div>' : '') +
    '<div class="stats">' + cells + (rec.drift == null ? '' : '<div class="stat"><small>Heart rate creep (drift)</small><b>' + rec.drift.toFixed(1) + '%</b></div>') + '</div>' + runChart(S.samples) +
    '<div class="row"><button class="btn wide" data-act="export">Export TCX</button>' +
    '<button class="btn danger wide' + (ui.armed === 'delete' ? ' armed' : '') + '" data-act="delete">' + (ui.armed === 'delete' ? 'Tap again to delete this run' : 'Delete') + '</button>' +
    '<button class="btn wide" data-act="go" data-to="history">Back</button></div></div>';
}
function viewSummary() {
  const S = state.summary;
  if (!S) return '<div class="screen"><button class="btn" data-act="go" data-to="library">Library</button></div>';
  if (S.rec.kind === 'run') return viewRunSummary(S);
  const rec = S.rec, m = rec.m, p = S.proposal;
  const num = (v, unit, d) => (v == null ? '—' : (d ? v.toFixed(d) : Math.round(v)) + (unit || ''));
  const cells = [
    ['Duration', fmtClock(rec.duration)], ['Avg power', num(m.avgPower, ' W')], ['NP', num(m.np, ' W')],
    ['IF', num(m.if, '', 2)], ['TSS', '<span id="sTss" data-raw="' + (m.tss == null ? '' : m.tss) + '">' + num(m.tss) + '</span>'], ['Work', num(m.kj, ' kJ')],
    ['Avg HR', num(m.avgHr, ' bpm')], ['Max HR', num(m.maxHr, ' bpm')],
    ['Best 1 min', num(m.best.p60, ' W')], ['Best 5 min', num(m.best.p300, ' W')], ['Best 20 min', num(m.best.p1200, ' W')],
    ['eFTP', '<span id="sEftp">' + num(m.eftp, ' W') + '</span>']
  ].map(c => '<div class="stat"><small>' + c[0] + '</small><b>' + c[1] + '</b></div>').join('');
  const tooShort = S.fresh && rec.kind === 'ramp' && state.ride && state.ride.rampTest.tooShort;
  const prompt = S.fresh && p && !S.handled
    ? '<div class="panel stack" id="ftpPrompt"><h2>Your FTP looks like ' + p.ftp + '. Update?</h2><div class="row">' +
      '<button class="btn primary grow" data-act="ftp-use">Use ' + p.ftp + '</button>' +
      '<button class="btn grow" data-act="ftp-keep">' + (state.ftp ? 'Keep ' + state.ftp : 'Not now') + '</button></div></div>' : '';
  const buttons = S.fresh
    ? '<button class="btn wide" data-act="export">Export TCX</button><button class="btn primary wide" data-act="done">Done</button>'
    : '<button class="btn wide" data-act="export">Export TCX</button>' +
      '<button class="btn danger wide' + (ui.armed === 'delete' ? ' armed' : '') + '" data-act="delete">' + (ui.armed === 'delete' ? 'Tap again to delete this ride' : 'Delete') + '</button>' +
      '<button class="btn wide" data-act="go" data-to="history">Back</button>';
  return '<div class="screen stack"><div><h1>' + esc(rec.name) + '</h1><div class="muted">' + fmtDateTime(rec.startedAt) +
    (rec.ftp ? ' · FTP ' + rec.ftp : '') + (!S.fresh && rec.feel ? ' · felt ' + FEELS.find(f => f[0] === rec.feel)[1].toLowerCase() : '') + '</div></div>' +
    (S.fresh ? t2Panel() + feelRow(rec) : '') +
    (tooShort ? '<div class="note">Too short to score. A ramp test needs at least 5 minutes.</div>' : '') +
    prompt + '<div class="stats">' + cells + '</div>' + powerChart(rec, S.samples) +
    '<div class="row" style="flex-wrap:wrap">' + buttons + '</div></div>';
}

// ---- History ----
function viewHistory() {
  const rows = ui.history.map(h =>
    '<button class="item" data-act="open-ride" data-id="' + h.id + '"><span><b>' + esc(h.name) + '</b><br><small class="muted">' + fmtDateTime(h.startedAt) +
    '</small></span><span class="muted" style="text-align:right">' + fmtClock(h.duration) + (h.kind === 'run' ? ' · ' + miles(h.dist) + ' mi' + (h.est ? ' est.' : '')
      : ' · NP ' + show(h.m.np) + ' · TSS ' + (h.m.tss == null ? '—' : Math.round(h.m.tss))) + '</span></button>').join('');
  return '<div class="screen"><div class="topbar"><button class="btn small" data-act="go" data-to="library">‹ Library</button><h2>History</h2></div>' +
    '<div class="list">' + (rows || '<p class="muted">No rides yet. Finish one and it shows up here.</p>') + '</div></div>';
}
async function openRide(id) {
  const rec = ui.history.find(r => r.id === id);
  if (!rec) return;
  let samples = [];
  try { samples = await RideStore.samples(id); } catch (e) { /* show the summary without the chart */ }
  state.summary = { rec, samples, metrics: null, proposal: null, fresh: false };
  go('summary');
}
async function deleteRide() {
  const S = state.summary;
  if (!S) return;
  try { await RideStore.del(S.rec.id); } catch (e) { /* ignore */ }
  await refreshHistory();
  go('history');
}

// ---- Settings ----
function viewSettings() {
  const tog = (k, label) => '<button class="btn wide' + (state.settings[k] ? ' on' : '') + '" data-act="toggle" data-k="' + k + '" aria-pressed="' + state.settings[k] +
    '" style="justify-content:space-between"><span>' + label + '</span><b>' + (state.settings[k] ? 'On' : 'Off') + '</b></button>';
  return '<div class="screen stack"><div class="topbar"><button class="btn small" data-act="go" data-to="library">‹ Library</button><h2>Settings</h2></div>' +
    '<div class="panel stack"><h3>FTP (watts)</h3><div class="stepper">' +
    [-10, -1].map(d => '<button class="btn" data-act="ftp-step" data-d="' + d + '">−' + (-d) + '</button>').join('') +
    '<div class="val" id="ftpVal">' + (state.ftp || '—') + '</div>' +
    [1, 10].map(d => '<button class="btn" data-act="ftp-step" data-d="' + d + '">+' + d + '</button>').join('') +
    '</div><div class="muted">' + esc(ftpLine()) + '</div></div>' +
    ceilingSettings() + tmToggle() + tog('voice', 'Voice prompts') + tog('beeps', 'Beeps before hard intervals') + tog('autoEase', 'Auto-ease when cadence drops') + tog('keepAwake', 'Keep the screen awake') +
    '<button class="btn danger wide' + (ui.armed === 'clear' ? ' armed' : '') + '" data-act="clear">' +
    (ui.armed === 'clear' ? 'Tap again to delete every ride' : 'Clear ride history') + '</button></div>';
}

// ---- Export: share sheet if possible, else a download link, else open the XML in a tab ----
async function exportTcx() {
  const S = state.summary;
  if (!S) return;
  const ride = { startedAt: S.rec.startedAt, name: S.rec.name, duration: S.rec.duration, samples: S.samples, sport: S.rec.kind === 'run' ? 'run' : 'bike' };
  const xml = C.toTCX(ride), name = C.tcxFilename(ride), mime = 'application/vnd.garmin.tcx+xml';
  try {
    const file = new File([xml], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: S.rec.name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(new Blob([xml], { type: mime }));
  const a = document.createElement('a');
  if ('download' in a) {
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else window.open(url);
}

