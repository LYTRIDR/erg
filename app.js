// ERG app, part 1 of 5: state, storage, sound, Bluetooth drivers and the ride engine.
// The four parts are plain scripts loaded in order by index.html and share one top-level scope
// (app.js, views.js, plan-ui.js, coach-ui.js, main.js). Split only to keep each file small.
'use strict';

const C = ERGCore;
const { UUIDS, zoneOf, flattenWorkout, targetAt, computeMetrics, fmtClock, fmtHM } = C;
const WK = globalThis.WORKOUTS, CATS = globalThis.WORKOUT_CATEGORIES;

// ---------------------------------------------------------------------------
// URL flags. Test mode and debug hooks exist only when one of these is present.
//   ?sim=1        demo trainer button   ?speed=N  clock runs N x faster, audio off
//   ?simFail=380  demo trainer collapses once the target reaches 380 W
// ---------------------------------------------------------------------------
const Q = new URLSearchParams(location.search);
const SIM = Q.get('sim') === '1';
const SPEED = Math.min(600, Math.max(1, Number(Q.get('speed')) || 1));
const TESTING = SIM || Q.has('speed');
const SIM_FAIL = Number(Q.get('simFail')) || 0;
const HAS_BT = !!navigator.bluetooth;
const HOME = TESTING && Q.get('home') !== '1' ? 'library' : 'today';   // where Continue / Done / back buttons lead

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = s => String(s).replace(/[&<>"']/g, c => ESC[c]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const round2 = v => Math.round(v * 100) / 100;
const fmtDay = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fmtDateTime = ms => fmtDay(ms) + ', ' + new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const nz = (v, d) => (v == null || !isFinite(v) ? d : v);
const show = (v, unit) => (v == null || !isFinite(v) ? '—' : Math.round(v) + (unit || ''));

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  screen: 'connect',               // set to HOME at start-up outside the test harness
  ftp: null,                       // watts, or null when not set
  ftpSource: null,                 // {kind:'ramp'|'20min'|'manual'|'auto', date}
  settings: { voice: true, beeps: true, autoEase: true, keepAwake: true, tmControl: false },
  trainer: null, hrm: null, treadmill: null,
  ride: null,                      // see beginRide()
  live: { power: null, cadence: null, hr: null, lastDataAt: 0, hrAt: 0, recent: [] },
  summary: null,                   // what the Summary screen is showing
  status: '',                      // last trainer / heart-rate status line
  hrCeil: { on: null, bpm: null }, // easy heart-rate ceiling; null = the default from the last tests
  ftpHistory: []                   // [{ftp, at, kind}], oldest first
};
const ui = { cat: 'all', dur: null, workoutId: null, scale: 1, armed: null, noteDismissed: false, history: [], sheet: null, handFtp: 200, planWeek: null, planSession: null, g: null };

// ---------------------------------------------------------------------------
// Preferences (localStorage; every access is wrapped, it can be unavailable)
// ---------------------------------------------------------------------------
const PREF_KEY = 'erg.v1';
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
    if (!p) return;
    if (isFinite(p.ftp) && p.ftp > 0) state.ftp = p.ftp;
    if (p.ftpSource && typeof p.ftpSource === 'object') state.ftpSource = p.ftpSource;
    if (p.settings) for (const k of Object.keys(state.settings)) if (typeof p.settings[k] === 'boolean') state.settings[k] = p.settings[k];
    ui.noteDismissed = !!p.autoLockNoteDismissed;
    if (p.hrCeil && typeof p.hrCeil === 'object') {
      if (typeof p.hrCeil.on === 'boolean') state.hrCeil.on = p.hrCeil.on;
      if (isFinite(p.hrCeil.bpm) && p.hrCeil.bpm > 0) state.hrCeil.bpm = p.hrCeil.bpm;
    }
    if (Array.isArray(p.ftpHistory)) state.ftpHistory = p.ftpHistory.filter(x => x && x.ftp > 0 && x.at > 0);
    else if (state.ftp && state.ftpSource && state.ftpSource.date) state.ftpHistory = [{ ftp: state.ftp, at: state.ftpSource.date, kind: state.ftpSource.kind }];
  } catch (e) { /* ignore */ }
}
function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ ftp: state.ftp, ftpSource: state.ftpSource, settings: state.settings, autoLockNoteDismissed: ui.noteDismissed,
      hrCeil: state.hrCeil, ftpHistory: state.ftpHistory }));
  } catch (e) { /* ignore */ }
}
function setFtp(watts, kind) {
  state.ftp = clamp(Math.round(watts), 40, 700);
  state.ftpSource = { kind: kind || 'manual', date: Date.now() };
  const last = state.ftpHistory[state.ftpHistory.length - 1];          // stepping by hand is one change, not ten
  if (last && last.kind === 'manual' && state.ftpSource.kind === 'manual' && fmtDay(last.at) === fmtDay(Date.now())) state.ftpHistory.pop();
  state.ftpHistory = state.ftpHistory.concat({ ftp: state.ftp, at: Date.now(), kind: state.ftpSource.kind }).slice(-60);
  savePrefs();
}
const FTP_WORDS = { ramp: 'ramp test', '20min': '20-min test', manual: 'set by hand', auto: 'from a ride' };
function ftpLine() {
  if (!state.ftp) return 'FTP not set — do the Ramp Test';
  const s = state.ftpSource;
  return 'FTP ' + state.ftp + (s ? ' · ' + (FTP_WORDS[s.kind] || s.kind) + ', ' + fmtDay(s.date) : '');
}

// ---------------------------------------------------------------------------
// Ride storage: IndexedDB (summary in 'rides', 1 Hz samples in 'samples'),
// falling back to localStorage if IndexedDB throws.
// ---------------------------------------------------------------------------
// Ride samples are 5 long. Run samples add actual belt mph and distance in metres (7 long).
const packSamples = ss => ss.map(s => (s.dist === undefined ? [s.t, s.target, s.power, s.cadence, s.hr] : [s.t, s.target, null, null, s.hr, s.mph, s.dist]));
const unpackSamples = a => a.map(x => (x.length > 5 ? { t: x[0], target: x[1], hr: x[4], mph: x[5], dist: x[6] } : { t: x[0], target: x[1], power: x[2], cadence: x[3], hr: x[4] }));

const RideStore = (() => {
  const LS_LIST = 'erg.rides', LS_S = 'erg.s.';
  let dbp = null, useLS = false;
  function open() {
    if (!dbp) dbp = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open('erg', 1);
        req.onupgradeneeded = () => { req.result.createObjectStore('rides', { keyPath: 'id' }); req.result.createObjectStore('samples'); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB error'));
        req.onblocked = () => reject(new Error('IndexedDB blocked'));
      } catch (e) { reject(e); }
    });
    return dbp;
  }
  const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error || new Error('IndexedDB error')); });
  const asPromise = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  async function run(viaIdb, viaLs) {
    if (!useLS) { try { return await viaIdb(await open()); } catch (e) { useLS = true; } }
    return viaLs();
  }
  const lsList = () => { try { return JSON.parse(localStorage.getItem(LS_LIST) || '[]'); } catch (e) { return []; } };
  const byNewest = (a, b) => b.startedAt - a.startedAt;

  return {
    put: (ride, samples) => run(async db => {
      const tx = db.transaction(['rides', 'samples'], 'readwrite');
      tx.objectStore('rides').put(ride);
      tx.objectStore('samples').put(packSamples(samples), ride.id);
      await done(tx);
      return true;
    }, () => {
      try {
        localStorage.setItem(LS_S + ride.id, JSON.stringify(packSamples(samples)));
        localStorage.setItem(LS_LIST, JSON.stringify(lsList().filter(r => r.id !== ride.id).concat(ride)));
        return true;
      } catch (e) { return false; }
    }),
    update: ride => run(async db => {                          // the summary record only; samples stay as they are
      const tx = db.transaction('rides', 'readwrite');
      tx.objectStore('rides').put(ride);
      await done(tx);
    }, () => {
      try { localStorage.setItem(LS_LIST, JSON.stringify(lsList().filter(r => r.id !== ride.id).concat(ride))); } catch (e) { /* ignore */ }
    }),
    all: () => run(async db => (await asPromise(db.transaction('rides').objectStore('rides').getAll())).sort(byNewest),
      () => lsList().sort(byNewest)),
    samples: id => run(async db => unpackSamples((await asPromise(db.transaction('samples').objectStore('samples').get(id))) || []),
      () => { try { return unpackSamples(JSON.parse(localStorage.getItem(LS_S + id) || '[]')); } catch (e) { return []; } }),
    del: id => run(async db => {
      const tx = db.transaction(['rides', 'samples'], 'readwrite');
      tx.objectStore('rides').delete(id); tx.objectStore('samples').delete(id);
      await done(tx);
    }, () => {
      try { localStorage.removeItem(LS_S + id); localStorage.setItem(LS_LIST, JSON.stringify(lsList().filter(r => r.id !== id))); } catch (e) { /* ignore */ }
    }),
    clear: () => run(async db => {
      const tx = db.transaction(['rides', 'samples'], 'readwrite');
      tx.objectStore('rides').clear(); tx.objectStore('samples').clear();
      await done(tx);
    }, () => {
      try { lsList().forEach(r => localStorage.removeItem(LS_S + r.id)); localStorage.removeItem(LS_LIST); } catch (e) { /* ignore */ }
    })
  };
})();

// Newest-first list of saved rides, kept in memory for the Library "Suggested" badge.
async function refreshHistory() {
  try { ui.history = await RideStore.all(); } catch (e) { ui.history = []; }
}

// ---------------------------------------------------------------------------
// Voice and beeps. Audio is off when ?speed= is used, but in test mode we still
// log what would have been said / beeped so the e2e test can look at it.
// ---------------------------------------------------------------------------
const testLog = { spoken: [], beeps: 0 };
let audioCtx = null;
function getAudio() {
  if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
  return audioCtx;
}
// iOS only allows sound after a tap, so the Start tap unlocks both engines.
function unlockAudio() {
  if (SPEED !== 1) return;
  try { if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (e) { /* ignore */ }
  try { const a = getAudio(); if (a && a.resume) a.resume(); } catch (e) { /* ignore */ }
}
function say(text) {
  if (TESTING) testLog.spoken.push(text);
  if (!state.settings.voice || SPEED !== 1) return;
  try {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();                       // drop anything still queued
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.0;
    speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}
function beep() {                                   // 880 Hz for 80 ms
  if (TESTING) testLog.beeps++;
  if (!state.settings.beeps || SPEED !== 1) return;
  try {
    const a = getAudio();
    if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.25;
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + 0.08);
  } catch (e) { /* ignore */ }
}
function sayDur(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const part = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  return [h && part(h, 'hour'), m && part(m, 'minute'), s && part(s, 'second')].filter(Boolean).join(' ') || '0 seconds';
}

// ---------------------------------------------------------------------------
// Drivers. Common interface:
//   connect() / disconnect() / setTargetPower(w) / setSim({grade}) / start()
//   on('data', fn)   fn({power, cadence, hr, ...})
//   on('status', fn) fn(text, {action?})        name
// ---------------------------------------------------------------------------
class Emitter {
  constructor() { this._h = {}; }
  on(evt, fn) { (this._h[evt] = this._h[evt] || []).push(fn); return this; }
  emit(evt, ...args) { for (const fn of (this._h[evt] || [])) { try { fn(...args); } catch (e) { console.error(e); } } }
}

// Shared Web Bluetooth plumbing: pick a device, connect, and win it back after a drop.
class BleDevice extends Emitter {
  constructor(label) {
    super();
    this.label = label; this.name = ''; this.device = null; this.server = null;
    this.state = 'idle';                  // idle | connecting | connected | reconnecting | lost
    this._manual = false; this._looping = false;
    this._chain = Promise.resolve();      // GATT operations run strictly one after another
  }
  note(text, opts) { this.emit('status', text, opts || {}); }
  // Promise queue. The chain itself never rejects, so one failed write cannot jam the rest.
  _enqueue(task) {
    const p = this._chain.then(task);
    this._chain = p.then(() => {}, () => {});
    return p;
  }
  async connect() {
    this._manual = false; this.state = 'connecting';
    try {
      this.device = await this._request();                      // throws if the person cancels the picker
      this.name = this.device.name || this.label;
      this.device.addEventListener('gattserverdisconnected', () => this._dropped());
      await this._enqueue(() => this._open());
      this.state = 'connected';
      this._opened();
    } catch (e) {
      this.state = 'idle'; this._manual = true;                 // setup failed halfway: let go of the device
      try { if (this.device && this.device.gatt.connected) this.device.gatt.disconnect(); } catch (e2) { /* ignore */ }
      throw e;
    }
  }
  disconnect() {
    this._manual = true; this.state = 'idle';
    this._closed();
    try { if (this.device && this.device.gatt.connected) this.device.gatt.disconnect(); } catch (e) { /* ignore */ }
  }
  _dropped() { if (!this._manual) this.reconnect(); }
  // Up to 10 tries, 2 s apart. The workout clock keeps running meanwhile.
  async reconnect() {
    if (this._looping || !this.device) return;
    this._looping = true; this._manual = false; this.state = 'reconnecting';
    this.note(this.label + ' disconnected, reconnecting…');
    for (let i = 0; i < 10 && !this._manual; i++) {
      await sleep(2000);
      try {
        await this._enqueue(() => this._open());
        this.state = 'connected'; this._looping = false;
        this.note(this.label + ' reconnected');
        this._opened(true);
        return;
      } catch (e) { /* try again */ }
    }
    this._looping = false;
    if (this._manual) return;
    this.state = 'lost';
    this.note(this.label + ' lost. Tap Reconnect.', { action: 'reconnect', who: this.who });
  }
  _opened() {}
  _closed() {}
}

class BleTrainer extends BleDevice {
  constructor() {
    super('Trainer');
    this.who = 'trainer';
    this.cp = null; this.bike = null; this.powerOnly = false;
    this._waiters = new Map();            // request opcode -> resolver for the control point reply
    this._last = null;                    // last command {tag, bytes}: replayed on keepalive / reconnect
    this._next = null; this._flushQueued = false; this._keep = null;
    this._onCP = ev => this._handleCP(ev.target.value);
    this._onBike = ev => { try { this.emit('data', C.parseIndoorBikeData(ev.target.value)); } catch (e) { /* ignore */ } };
    this._onPower = ev => { try { this.emit('data', C.parseCyclingPower(ev.target.value)); } catch (e) { /* ignore */ } };
  }
  _request() {
    return navigator.bluetooth.requestDevice({
      filters: [{ services: [UUIDS.FTMS] }],
      optionalServices: [UUIDS.HRS, UUIDS.CPS, UUIDS.BATTERY, UUIDS.DEV_INFO]
    });
  }
  // Steps 2-5 of the connection sequence. Each await finishes before the next GATT call starts.
  async _open() {
    this.server = await this.device.gatt.connect();
    let svc = null, bike = null, cp = null;
    try { svc = await this.server.getPrimaryService(UUIDS.FTMS); } catch (e) { svc = null; }
    if (svc) {
      try { bike = await svc.getCharacteristic(UUIDS.INDOOR_BIKE); } catch (e) { bike = null; }
      if (!bike) {                                        // a treadmill was picked: stop before anything is written to it
        let belt = null;
        try { belt = await svc.getCharacteristic(UUIDS.TREADMILL_DATA); } catch (e) { belt = null; }
        if (belt) throw plainError('That looks like the treadmill, not the bike trainer. Pick the trainer in the list.');
      }
      try { cp = await svc.getCharacteristic(UUIDS.CONTROL_PT); } catch (e) { cp = null; }
    }
    this.cp = cp; this.bike = bike;
    // 3. Listen for control point replies first, then for bike data.
    if (cp) {
      cp.addEventListener('characteristicvaluechanged', this._onCP);
      try { await cp.startNotifications(); } catch (e) { this.note('Could not listen to the trainer’s control point.'); }
    }
    if (bike) {
      bike.addEventListener('characteristicvaluechanged', this._onBike);
      await bike.startNotifications();
    } else {
      await this._openPowerMeter();       // 9. no bike data: power-only fallback
    }
    if (!cp) return;
    // 4. Request control, wait up to 3 s for the reply.
    const reply = this._expect(0x00, 3000);
    await this._rawWrite(C.encRequestControl());
    const r = await reply;
    if (r === null) this.note('The trainer did not answer the control request. Carrying on anyway.');
    else if (r.result === C.CP_RESULT.NOT_PERMITTED) this.note('Another app has control of the trainer. Close the Wahoo app / Zwift, turn the trainer off and on, then reconnect.');
    // 5. Start (result ignored).
    try { await this._rawWrite(C.encStart()); } catch (e) { /* ignore */ }
  }
  async _openPowerMeter() {
    try {
      const svc = await this.server.getPrimaryService(UUIDS.CPS);
      const ch = await svc.getCharacteristic(UUIDS.CP_MEAS);
      ch.addEventListener('characteristicvaluechanged', this._onPower);
      await ch.startNotifications();
      this.powerOnly = true;
      this.note('This trainer only reports power, so the app cannot set the watts.');
    } catch (e) { throw new Error('This trainer does not share power data.'); }
  }
  _expect(op, ms) {                       // resolves with the parsed reply, or null on timeout
    return new Promise(resolve => {
      const timer = setTimeout(() => { this._waiters.delete(op); resolve(null); }, ms);
      this._waiters.set(op, r => { clearTimeout(timer); this._waiters.delete(op); resolve(r); });
    });
  }
  _handleCP(dv) {
    try {
      const r = C.parseControlPointResponse(dv);
      const w = this._waiters.get(r.requestOpcode);
      if (w) w(r);
    } catch (e) { /* ignore */ }
  }
  async _rawWrite(bytes) {
    const ch = this.cp;
    if (!ch) throw new Error('no control point');
    if (typeof ch.writeValueWithResponse === 'function') await ch.writeValueWithResponse(bytes);
    else await ch.writeValue(bytes);
  }
  // Newest command wins: while one is waiting in the queue, a newer one replaces it.
  _send(tag, bytes) {
    this._last = { tag, bytes };
    if (this.state !== 'connected' || !this.cp) return;     // replayed once we are back
    this._next = this._last;
    if (this._flushQueued) return;
    this._flushQueued = true;
    this._enqueue(async () => {
      this._flushQueued = false;
      const cmd = this._next; this._next = null;
      if (!cmd) return;
      try { await this._rawWrite(cmd.bytes); } catch (e) { this.note('Trainer write failed: ' + ((e && e.message) || e)); }
    }).catch(() => {});
  }
  setTargetPower(w) { this._send('erg', C.encSetTargetPower(w)); }
  setSim(o) { this._send('sim', C.encSetSim(o)); }
  start() {
    if (this.state !== 'connected' || !this.cp) return;
    this._enqueue(async () => { try { await this._rawWrite(C.encStart()); } catch (e) { /* ignore */ } }).catch(() => {});
  }
  _opened(again) {
    if (!this._keep) this._keep = setInterval(() => { if (this._last) this._send(this._last.tag, this._last.bytes); }, 10000);   // keepalive
    if (again && this._last) this._send(this._last.tag, this._last.bytes);                                                       // re-send target/sim
  }
  _closed() { clearInterval(this._keep); this._keep = null; }
}

class BleHeartRate extends BleDevice {
  constructor() {
    super('Heart rate');
    this.who = 'hrm';
    this._onHr = ev => { try { const b = C.parseHeartRate(ev.target.value); if (b != null) this.emit('data', { hr: b }); } catch (e) { /* ignore */ } };
  }
  _request() { return navigator.bluetooth.requestDevice({ filters: [{ services: [UUIDS.HRS] }] }); }
  async _open() {
    this.server = await this.device.gatt.connect();
    const svc = await this.server.getPrimaryService(UUIDS.HRS);
    const ch = await svc.getCharacteristic(UUIDS.HR_MEAS);
    ch.addEventListener('characteristicvaluechanged', this._onHr);
    await ch.startNotifications();
  }
}

// A message meant to be shown to the person exactly as written.
const plainError = text => Object.assign(new Error(text), { plain: true });
const TM_REFUSED = 'The treadmill did not accept that. Set the speed on its console.';

// Bluetooth FTMS treadmill. It only listens, unless the person has turned on "Let the app set
// treadmill speed" AND taps a "Set N mph" button: then, and only then, one Request Control (once per
// connection) and one Set Target Speed. Never Start/Resume, never incline, no keepalive.
class BleTreadmill extends BleDevice {
  constructor() {
    super('Treadmill');
    this.who = 'treadmill';
    this.cp = null; this.canSetSpeed = false;
    this._controlled = false; this._listening = false; this._waiter = null;
    this._onData = ev => {
      try {
        const d = C.parseTreadmillData(ev.target.value), out = {};
        if (d.speedKph !== undefined) out.mph = C.kphToMph(d.speedKph);
        if (d.distanceM !== undefined) out.distanceM = d.distanceM;
        if (d.inclinePct !== undefined) out.inclinePct = d.inclinePct;
        if (d.hr) out.hr = d.hr;
        this.emit('data', out);
      } catch (e) { /* ignore */ }
    };
    this._onCP = ev => {
      try {
        const r = C.parseControlPointResponse(ev.target.value), w = this._waiter;
        if (w && r.opcode === 0x80 && r.requestOpcode === w.op) { this._waiter = null; w.done(r.ok); }
      } catch (e) { /* ignore */ }
    };
  }
  _request() { return navigator.bluetooth.requestDevice({ filters: [{ services: [UUIDS.FTMS] }] }); }
  async _open() {
    this.server = await this.device.gatt.connect();
    this._controlled = false; this._listening = false; this.cp = null; this.canSetSpeed = false;
    const svc = await this.server.getPrimaryService(UUIDS.FTMS);
    let data = null;
    try { data = await svc.getCharacteristic(UUIDS.TREADMILL_DATA); } catch (e) { data = null; }
    if (!data) throw plainError('That looks like the bike trainer, not the treadmill. Pick the treadmill in the list.');
    data.addEventListener('characteristicvaluechanged', this._onData);
    await data.startNotifications();
    try {
      const f = await svc.getCharacteristic(UUIDS.FTMS_FEATURE);
      this.canSetSpeed = C.parseFtmsFeature(await f.readValue()).speedTarget;
    } catch (e) { this.canSetSpeed = false; }
    if (this.canSetSpeed) {
      try { this.cp = await svc.getCharacteristic(UUIDS.CONTROL_PT); } catch (e) { this.cp = null; this.canSetSpeed = false; }
    }
  }
  _command(bytes) {                       // one write, then wait up to 3 s for the reply
    return this._enqueue(async () => {
      if (!this._listening) {             // subscribe only once the person has asked for a change
        this.cp.addEventListener('characteristicvaluechanged', this._onCP);
        await this.cp.startNotifications();
        this._listening = true;
      }
      let timer;
      const reply = new Promise(resolve => {
        timer = setTimeout(() => { this._waiter = null; resolve(false); }, 3000);
        this._waiter = { op: bytes[0], done: ok => { clearTimeout(timer); resolve(ok); } };
      });
      try {
        if (typeof this.cp.writeValueWithResponse === 'function') await this.cp.writeValueWithResponse(bytes);
        else await this.cp.writeValue(bytes);
      } catch (e) { clearTimeout(timer); this._waiter = null; return false; }
      return reply;
    });
  }
  // Resolves 'ok', 'refused', or 'skipped' (stillWanted() said no before the speed was sent).
  async setSpeed(mph, stillWanted) {
    if (this.state !== 'connected' || !this.cp) return 'refused';
    try {
      if (!this._controlled) {
        if (!await this._command(C.encRequestControl())) return 'refused';
        this._controlled = true;
      }
      if (stillWanted && !stillWanted()) return 'skipped';
      return await this._command(C.encSetTargetSpeed(C.mphToKph(mph))) ? 'ok' : 'refused';
    } catch (e) { return 'refused'; }
  }
}

// Demo treadmill (?sim=1). The belt follows the speed the session last announced, about 3 s behind.
class SimTreadmill extends Emitter {
  constructor() {
    super();
    this.name = 'Demo treadmill'; this.state = 'connected'; this.canSetSpeed = true;
    this.want = 0; this.mph = 0; this.dist = 0;
    this.log = [];                                     // every write the app sends
  }
  async connect() {}
  disconnect() {}
  announce(mph) { this.want = mph; }
  async setSpeed(mph, stillWanted) {
    this.log.push({ op: 0x00 });
    if (stillWanted && !stillWanted()) return 'skipped';
    this.log.push({ op: 0x02, mph });
    return 'ok';
  }
  step(dt) {                                           // dt in workout seconds
    this.mph += (this.want - this.mph) * (1 - Math.exp(-dt / 3));
    this.dist += C.mphToKph(this.mph) / 3.6 * dt;
    this.emit('data', { mph: this.mph, distanceM: this.dist, inclinePct: 1 });
  }
}

// Small seeded random generator, so the demo trainer behaves the same every run.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Demo trainer (?sim=1). The engine calls step() once per workout second, so samples line up.
class SimTrainer extends Emitter {
  constructor() {
    super();
    this.name = 'Demo trainer'; this.state = 'connected';
    this.mode = 'erg'; this.target = 0; this.grade = 0;
    this.p = 0; this.hr = 62; this.cad = 88;
    this.t = 0; this.log = [];                         // every command received, with the ride second
    this._rnd = mulberry32(2026);
  }
  async connect() { this.note('Demo trainer ready'); }
  disconnect() {}
  note(t) { this.emit('status', t, {}); }
  setClock(s) { this.t = s; }
  setTargetPower(w) { this.mode = 'erg'; this.target = w; this.log.push({ t: this.t, kind: 'erg', value: w }); }
  setSim(o) { this.mode = 'sim'; this.grade = (o && o.grade) || 0; this.log.push({ t: this.t, kind: 'sim', value: this.grade }); }
  start() {}
  step() {
    const noise = amp => (this._rnd() * 2 - 1) * amp;
    let want = this.mode === 'sim' ? 120 + 40 * this.grade : this.target;
    const amp = this.mode === 'sim' ? 10 : 8;
    // ?simFail: once the target reaches the limit, cadence falls 10 rpm/s to 0 and power follows it down.
    if (SIM_FAIL && this.mode === 'erg' && this.target >= SIM_FAIL) this.cad = Math.max(0, this.cad - 10);
    else this.cad = 88;
    want = want * (this.cad / 88);
    this.p += (want - this.p) * (1 - Math.exp(-1 / 2));                       // 2-second lag
    this.hr += (60 + 0.45 * this.p - this.hr) * (1 - Math.exp(-1 / 20));      // 20-second lag
    const cadence = this.cad === 88 ? Math.round(88 + noise(3)) : this.cad;
    this.emit('data', { power: Math.max(0, Math.round(this.p + noise(amp))), cadence, hr: Math.round(this.hr) });
  }
}

// "Ride without trainer": the clock runs, nothing is sent or recorded.
class NullTrainer extends Emitter {
  constructor() { super(); this.name = 'No trainer'; this.state = 'connected'; }
  async connect() {}
  disconnect() {}
  setTargetPower() {}
  setSim() {}
  start() {}
}

// ---------------------------------------------------------------------------
// Live data
// ---------------------------------------------------------------------------
function onTrainerData(d) {
  const L = state.live, now = performance.now();
  if (d.power != null) { L.power = d.power; L.recent.push(d.power); if (L.recent.length > 3) L.recent.shift(); }
  if (d.cadence != null) L.cadence = d.cadence;
  if (d.hr != null && !state.hrm) { L.hr = d.hr; L.hrAt = now; }
  L.lastDataAt = now;
}
function onHrData(d) { state.live.hr = d.hr; state.live.hrAt = performance.now(); }
const belt = { mph: null, at: 0, distanceM: null, distAt: 0 };          // latest treadmill readings
function onTreadmillData(d) {
  const now = performance.now();
  if (d.mph != null) { belt.mph = d.mph; belt.at = now; t2Belt(d.mph); }
  if (d.distanceM != null) { belt.distanceM = d.distanceM; belt.distAt = now; if (typeof runDistance === 'function') runDistance(d.distanceM); }
  if (d.hr != null && !state.hrm) { state.live.hr = d.hr; state.live.hrAt = now; }
}
// Seconds since data last arrived, measured on the ride clock (so ?speed= tests stay consistent).
const ageOf = t => (t > 0 ? (performance.now() - t) * SPEED / 1000 : Infinity);
const avg3 = () => {
  const L = state.live;
  return ageOf(L.lastDataAt) <= 3 && L.recent.length ? L.recent.reduce((a, b) => a + b, 0) / L.recent.length : null;
};
const lightWatts = () => (state.ftp ? Math.round(0.4 * state.ftp) : 80);
const safe = fn => { try { return fn(); } catch (e) { console.error(e); } };

let toastTimer = null;
function toast(text, opts) {
  opts = opts || {};
  const el = $('toast');
  const sticky = opts.action === 'reconnect';
  el.innerHTML = '<span>' + esc(text) + '</span>' +
    (sticky ? '<button class="btn" data-act="reconnect" data-who="' + esc(opts.who || 'trainer') + '">Reconnect</button>' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => { el.hidden = true; }, opts.ms || 7000);
}

function wire(dev) {
  dev.on('data', dev instanceof BleHeartRate ? onHrData : dev instanceof BleTreadmill || dev instanceof SimTreadmill ? onTreadmillData : onTrainerData);
  dev.on('status', (text, opts) => {
    state.status = text; toast(text, opts);
    if (state.screen === 'connect') render();
  });
}
const friendly = e => (e && e.plain ? e.message : e && e.name === 'NotFoundError' ? 'No device was chosen.' : 'Could not connect: ' + ((e && e.message) || e));

async function connectTrainer() {
  if (!HAS_BT) return;
  if (state.trainer && state.trainer.disconnect) safe(() => state.trainer.disconnect());
  const t = new BleTrainer(); wire(t);
  state.status = 'Pick your trainer in the Bluetooth list…'; render();
  try { await t.connect(); state.trainer = t; state.status = 'Connected to ' + t.name + '.'; }
  catch (e) { state.trainer = null; state.status = friendly(e); }
  render();
}
async function connectHrm() {
  if (!HAS_BT) return;
  if (state.hrm) safe(() => state.hrm.disconnect());
  const h = new BleHeartRate(); wire(h);
  state.status = 'Pick your heart rate strap in the Bluetooth list…'; render();
  try { await h.connect(); state.hrm = h; state.status = 'Heart rate: ' + h.name + '.'; }
  catch (e) { state.hrm = null; state.status = friendly(e); }
  render();
}
function useDemo() {
  const t = new SimTrainer(); wire(t);
  state.trainer = t; state.status = 'Demo trainer ready.'; render();
}
const treadmillLine = t => 'Treadmill connected. It reports speed and distance. ' +
  (t.canSetSpeed ? 'It says it accepts speed changes from an app.' : 'It does not accept speed changes from an app; set speeds on its console.');
function dropTreadmill() {
  if (state.treadmill) safe(() => state.treadmill.disconnect());
  state.treadmill = null; belt.mph = belt.distanceM = null; belt.at = belt.distAt = 0;
}
async function connectTreadmill() {
  if (!HAS_BT) return;
  dropTreadmill();
  const t = new BleTreadmill(); wire(t);
  state.status = 'Pick your treadmill in the Bluetooth list…'; render();
  try { await t.connect(); state.treadmill = t; state.status = treadmillLine(t); }
  catch (e) { state.treadmill = null; state.status = friendly(e); }
  render();
}
function useDemoTreadmill() {
  dropTreadmill();
  const t = new SimTreadmill(); wire(t);
  state.treadmill = t; state.status = treadmillLine(t); render();
}
function useNoTrainer() { state.trainer = new NullTrainer(); startFlow(ui.workoutId); }

// ---------------------------------------------------------------------------
// Ride engine
// ---------------------------------------------------------------------------
function startFlow(id) {
  const w = WK.find(x => x.id === id);
  if (!w) return;
  if (!state.trainer) { toast('Connect a trainer first.'); return; }
  const f = flattenWorkout(w, state.ftp);
  if (!state.ftp && f.kind !== 'ramp' && !f.segments.every(x => x.kind === 'free')) { openSheet('needftp'); return; }     // targets are fractions of FTP
  beginRide(w);
}

function beginRide(workout) {
  const f = flattenWorkout(workout, state.ftp);
  const r = state.ride = {
    workout, kind: f.kind, segments: f.segments, duration: f.duration, ifEstimate: f.ifEstimate, tssEstimate: f.tssEstimate,
    ftp: state.ftp, elapsed: 0, segIndex: -1, scale: ui.scale, grade: 0, paused: false,
    samples: [], startedAt: Date.now(), rampTest: { failed: false, done: false, ftp: null, bestMinute: null, tooShort: false },
    lastSec: -1, dist: 0, offGrade: 1, sentTarget: null, lowCad: 0, erg: true, hrMon: C.hrCeilingMonitor(), lastEase: -1e9, segSum: 0, segN: 0, finished: false, detector: C.rampFailureDetector()
  };
  ui.scale = 1; ui.armed = null;
  state.summary = null;
  state.live.recent = [];
  unlockAudio(); acquireWake();
  const tr = state.trainer;
  safe(() => tr.start());
  lastTick = performance.now();
  advance(r);                                  // second 0: first target goes out immediately
  state.screen = 'ride'; render();
}

let lastTick = performance.now();
// Clock: elapsed grows by real time (performance.now deltas) x speed, only while running.
function tick() {
  const now = performance.now(), dt = now - lastTick;
  lastTick = now;
  t2Tick();
  if (state.screen === 'guide') { guideTick(dt * SPEED / 1000); return; }
  const r = state.ride;
  if (!r || r.finished || r.paused || state.screen !== 'ride') return;
  r.elapsed += dt * SPEED / 1000;
  advance(r);
  if (state.screen === 'ride') updateRide();
}
setInterval(tick, 250);

// Handle every whole second that has passed, one at a time, so a long tick (or ?speed=60)
// still gives one sample per second and never skips a segment change.
function advance(r) {
  const upTo = Math.floor(r.elapsed);
  while (r.lastSec < upTo && !r.finished) { r.lastSec++; secondTick(r, r.lastSec); }
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = s => cap(s) + (/[.!?]$/.test(s) ? '' : '.');
const isWork = seg => seg.label === 'Work' || seg.kind === 'free';

function secondTick(r, s) {
  const tr = state.trainer;
  if (tr && tr.setClock) tr.setClock(s);
  const seg = C.segmentAt(r.segments, s);
  if (!seg) { finishRide(); return; }                       // past the end of the plan
  if (seg.idx !== r.segIndex) enterSegment(r, seg, s);
  const late = SPEED === 1 && r.elapsed - s > 2;              // catching up after a stall: skip beeps and prompts

  let target = null;
  if (seg.kind === 'ramptest') {
    const t = s - seg.start;
    target = pushTarget(r, s, false);
    if (t > 0 && t % 60 === 0 && !late) say(String(target));  // each step: just the watts
  } else if (seg.kind !== 'free') target = pushTarget(r, s, false);   // ramps re-send whenever the target moves 1 W

  if (tr && tr.step) tr.step();                              // demo trainer: one data point per ride second
  const sample = recordSample(r, s, target);
  r.dist += C.roadSpeed(sample.power || 0);                  // metres this second, from power on a flat road
  if (easyRide(r.workout) && r.hrMon.feed(s, sample.hr, ceilingBpm(), true) && !late) {
    hrWarn('Heart rate is above easy. Ease 5 percent.');
    if (r.erg && seg.kind !== 'free') { r.scale = clamp(round2(r.scale - 0.05), 0.5, 1.5); pushTarget(r, s, true); }   // easing is allowed by itself
  }
  if (seg.kind === 'free' && sample.power != null) { r.segSum += sample.power; r.segN++; }

  // Spoken and audible cues
  const rem = seg.start + seg.dur - s;                       // seconds left, counting this one
  const next = r.segments[seg.idx + 1];
  if (!late) {
    if (rem >= 1 && rem <= 3 && next && next.from > seg.to + 0.005) beep();          // 3-2-1 into a harder segment
    if (rem === 10 && isWork(seg) && seg.dur >= 30) say('Ten seconds.');
    if (seg.kind !== 'ramptest' && seg.dur >= 600 && s === seg.start + Math.floor(seg.dur / 2)) say('Halfway.');
  }

  if (seg.kind === 'ramptest') {
    if (r.detector.feed({ t: s - seg.start, target, power: sample.power, cadence: sample.cadence })) finishRampTest(r, s, true);
  } else if (state.settings.autoEase && r.erg && seg.kind === 'erg' && seg.from >= 0.85 && sample.power != null && sample.cadence != null) {
    r.lowCad = sample.cadence < 55 ? r.lowCad + 1 : 0;       // auto-ease: cadence under 55 for 8 s in a row
    if (r.lowCad >= 8 && s - r.lastEase >= 30) {
      r.scale = clamp(round2(r.scale - 0.05), 0.5, 1.5); r.lastEase = s; r.lowCad = 0;
      say('Easing 5 percent'); pushTarget(r, s, true);
    }
  } else r.lowCad = 0;
}

// Send the wanted watts if they changed (or force). Returns the target, null in free segments.
function pushTarget(r, s, force) {
  const seg = C.segmentAt(r.segments, s);
  if (!seg || seg.kind === 'free') return null;
  const w = targetAt(r.segments, s, r.ftp || 100, r.scale);      // ramp-test cooldown has no FTP: fractions are against 100
  if (w == null) return null;
  if (!r.erg) return w;                                        // ERG off: the number is for the rider, nothing is sent
  if (force || w !== r.sentTarget) { r.sentTarget = w; safe(() => state.trainer.setTargetPower(w)); }
  return w;
}

function recordSample(r, s, target) {
  const L = state.live, fresh = ageOf(L.lastDataAt) <= 3;
  const sample = {
    t: s, target,
    power: fresh && L.power != null ? L.power : null,
    cadence: fresh && L.cadence != null ? L.cadence : null,
    hr: heartRate(3)
  };
  r.samples.push(sample);
  return sample;
}

function announce(r, seg, w) {
  if (seg.kind === 'ramptest') return 'Ramp test. Start at ' + w + ' watts.';
  const cue = seg.cue ? ' ' + sentence(seg.cue) : '';
  if (seg.rest) return 'Easy, ' + sayDur(seg.dur) + '.' + cue;
  if (seg.kind === 'ramp') {
    const f = (r.ftp || 100) * r.scale, a = Math.round(seg.from * f), b = Math.round(seg.to * f);
    return sayDur(seg.dur) + (b >= a ? ', building from ' : ', easing from ') + a + ' to ' + b + ' watts.' + cue;
  }
  return sayDur(seg.dur) + ' at ' + w + ' watts.' + cue;
}

function enterSegment(r, seg, s) {
  r.segIndex = seg.idx; r.sentTarget = null; r.segSum = 0; r.segN = 0;
  if (seg.kind === 'free') {
    r.grade = seg.grade;
    safe(() => state.trainer.setSim({ grade: r.grade }));
    say(seg.cue ? sentence(seg.cue) : 'Free ride, ' + sayDur(seg.dur) + '.');
    return;
  }
  if (!r.erg) { r.grade = r.offGrade; safe(() => state.trainer.setSim({ grade: r.grade })); }
  const w = pushTarget(r, s, true);
  if (!seg.quiet) say(announce(r, seg, w));
}

// ---- ramp test ----
function scoreRampTest(r, secondsRidden) {
  const res = C.rampResult(r.samples), rt = r.rampTest;
  rt.done = true; rt.bestMinute = res.bestMinute;
  rt.tooShort = secondsRidden < 300 || res.ftp == null;       // under 5 minutes: no FTP
  rt.ftp = rt.tooShort ? null : res.ftp;
}
// Failure or "I'm done" at second s: score it, then rewrite the plan in place (test stops here, 5 min cooldown follows).
function finishRampTest(r, s, failed) {
  const seg = r.segments[r.segIndex];
  const ridden = s + 1 - seg.start;
  scoreRampTest(r, ridden);
  r.rampTest.failed = failed;
  say(r.rampTest.tooShort ? 'Too short to score.' : 'Done. Your FTP is ' + r.rampTest.ftp + '.');
  if (!r.ftp && r.rampTest.ftp) r.ftp = r.rampTest.ftp;        // from here on the plan is in terms of the new FTP
  const base = r.rampTest.ftp || r.ftp;
  const watts = base ? Math.max(60, Math.round(0.4 * base)) : 80;
  const frac = watts / (r.ftp || 100);                          // (still no FTP at all: fractions are against 100)
  seg.dur = ridden;
  r.segments.push({ idx: r.segments.length, start: seg.start + ridden, dur: 300, kind: 'erg', from: frac, to: frac, cue: null,
    zone: zoneOf(0.4), label: 'Cool-down', rest: true, quiet: true });   // quiet: do not talk over "Done. Your FTP is ..."
  r.duration = seg.start + ridden + 300;
}

// ---- buttons ----
function adjustScale(d) {
  const r = state.ride;
  if (!r || r.finished) return;
  r.scale = clamp(round2(r.scale + d), 0.5, 1.5);
  scheduleSend(); updateRide();
}
function adjustGrade(d) {
  const r = state.ride;
  if (!r || r.finished) return;
  r.grade = clamp(round2(r.grade + d), -10, 20);
  if (!r.erg && r.segments[r.segIndex].kind !== 'free') r.offGrade = r.grade;
  scheduleSend(); updateRide();
}
let sendTimer = null;
function scheduleSend() {                                    // debounce trainer writes by 300 ms
  clearTimeout(sendTimer);
  sendTimer = setTimeout(() => { const r = state.ride; if (r && !r.finished && !r.paused) sendNow(r); }, 300);
}
function sendNow(r) {
  const seg = C.segmentAt(r.segments, Math.max(0, r.lastSec));
  if (!r.erg || (seg && seg.kind === 'free')) safe(() => state.trainer.setSim({ grade: r.grade }));
  else pushTarget(r, Math.max(0, r.lastSec), true);
}
function togglePause() {
  const r = state.ride;
  if (!r || r.finished) return;
  r.paused = !r.paused;
  if (r.paused) goLight(r);                                                 // pedals go light
  else sendNow(r);                                                          // back to the real target
  lastTick = performance.now();
  updateRide();
}
// With ERG off nothing may send a watts target, so "light" is a flat road instead.
const goLight = r => safe(() => (r.erg ? state.trainer.setTargetPower(lightWatts()) : state.trainer.setSim({ grade: 0 })));
const OFF_GRADE = 1;
function toggleErg() {                            // resets to On with every new ride
  const r = state.ride;
  if (!r || r.finished || r.segments[r.segIndex].kind === 'ramptest') return;
  clearTimeout(sendTimer);
  r.erg = !r.erg; r.sentTarget = null; r.lowCad = 0;
  if (!r.erg) { r.offGrade = OFF_GRADE; if (r.segments[r.segIndex].kind !== 'free') r.grade = OFF_GRADE; }
  if (r.paused) goLight(r); else sendNow(r);
  say(r.erg ? 'ERG on.' : 'ERG off. Use your gears.');
  updateRide();
}
function skipSegment() {
  const r = state.ride;
  if (!r || r.finished) return;
  const seg = r.segments[r.segIndex];
  if (seg.kind === 'ramptest') { finishRampTest(r, r.lastSec, false); return; }   // "I'm done"
  if (seg.idx >= r.segments.length - 1) return;
  // Cut this segment short and close the gap, so the timeline stays continuous.
  const newDur = r.lastSec + 1 - seg.start, cut = seg.dur - newDur;
  if (cut <= 0) return;
  seg.dur = newDur;
  for (let j = seg.idx + 1; j < r.segments.length; j++) r.segments[j].start -= cut;
  r.duration -= cut;
  updateRide();
}

// ---- finishing ----
function twentyMinuteFtp(r) {
  const seg = C.twentyMinuteEffort(r.segments);
  if (!seg) return null;
  const inside = r.samples.filter(s => s.t >= seg.start && s.t < seg.start + seg.dur);
  if (inside.length < 1140) return null;                     // effort was cut short
  return Math.round(0.95 * inside.reduce((a, s) => a + (s.power || 0), 0) / inside.length);
}
function makeProposal(r, m) {
  if (r.kind === 'ramp') return r.rampTest.ftp ? { ftp: r.rampTest.ftp, kind: 'ramp' } : null;     // a test always proposes
  if (r.kind === '20min') { const f = twentyMinuteFtp(r); return f ? { ftp: f, kind: '20min' } : null; }
  if (m.eftp && (!state.ftp || m.eftp >= 1.02 * state.ftp)) return { ftp: m.eftp, kind: 'auto' };    // never auto-lower
  return null;
}

function finishRide() {
  const r = state.ride;
  if (!r || r.finished) return;
  r.finished = true;
  clearTimeout(sendTimer);
  goLight(r);
  releaseWake();
  try { if ('speechSynthesis' in window && SPEED === 1) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  if (r.kind === 'ramp' && !r.rampTest.done) scoreRampTest(r, r.samples.length);   // ended by End, or ran out of plan
  const ftpUsed = r.ftp || r.rampTest.ftp || state.ftp || null;
  const m = computeMetrics(r.samples, ftpUsed, { isRampTest: r.kind === 'ramp' });
  const proposal = makeProposal(r, m);
  const rec = {
    id: r.startedAt, startedAt: r.startedAt, workoutId: r.workout.id, name: r.workout.name, cat: r.workout.cat, kind: r.kind,
    ftp: ftpUsed, duration: m.duration, plannedTss: r.tssEstimate,
    segments: r.segments.map(s => ({ start: s.start, dur: s.dur, kind: s.kind, from: s.from, to: s.to })),
    m: { avgPower: m.avgPower, maxPower: m.maxPower, avgCadence: m.avgCadence, avgHr: m.avgHr, maxHr: m.maxHr, kj: m.kj,
         np: m.np, if: m.if, tss: m.tss, best: m.best, eftp: proposal ? proposal.ftp : (r.kind === 'ramp' ? null : m.eftp) },
    day: todayIso(), feel: null
  };
  if (r.workout.cat === 'endurance') { rec.drift = C.drift(r.samples, 'ride'); rec.ef = C.powerPerBeat(r.samples); }
  const ps = ui.planSession && findSession(ui.planSession);
  if (ps && ps.workoutId === r.workout.id && (r.kind === 'ramp' ? !r.rampTest.tooShort : r.elapsed >= 0.6 * r.duration)) markDone(ps.id, r.elapsed / 60);
  state.summary = { rec, samples: r.samples, metrics: m, proposal, fresh: true };
  state.screen = 'summary';
  startT2();
  RideStore.put(rec, r.samples).then(ok => { if (!ok) toast('This ride could not be saved on this device. Export it now.'); return refreshHistory(); }).catch(() => {});
  render();
}

// ---- keep the screen awake ----
let wake = null;
async function acquireWake() {
  ui.noWake = false;
  if (!state.settings.keepAwake) return;
  try {
    if (navigator.wakeLock && navigator.wakeLock.request) wake = await navigator.wakeLock.request('screen');
    else ui.noWake = true;
  } catch (e) { /* the request can be refused; try again on the next visibilitychange */ }
}
function releaseWake() { try { if (wake) wake.release(); } catch (e) { /* ignore */ } wake = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ((state.screen === 'ride' && state.ride && !state.ride.finished) || (state.screen === 'guide' && ui.g && !ui.g.finished))) acquireWake();
});

