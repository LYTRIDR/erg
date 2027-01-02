// Browser test for the training plan screens. Run with:  node test/plan.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
if (process.env.NODE_TEST_CONTEXT && !process.env.ERG_E2E) { console.log('SKIP plan e2e: run it directly'); process.exit(0); }
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.ERG_SHOTS || '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, r));
const base = 'http://localhost:' + server.address().port + '/';
let fails = 0;
const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || extra == null ? '' : '  -> ' + extra)); if (!ok) fails++; };
const browser = await chromium.launch();
const errors = [];
async function open(query, viewport) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + query);
  return page;
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const scr = page => page.evaluate(() => window.__erg.state.screen);

// 1. Before the first session (the Kickoff week starts part way through)
let p = await open('sim=1&home=1&date=2026-12-30');
check('opens on Today', await scr(p) === 'today');
check('before: says when the plan starts', /Your plan starts Friday, Jan 1/.test(await p.textContent('body')));
await shot(p, '1-before');

// 2. Friday Jan 1: strength, step by step
p = await open('sim=1&speed=30&home=1&date=2027-01-01');
check('Jan 1 header', /Friday, Jan 1/.test(await p.textContent('#planHead')) && /Week 1 of 24/.test(await p.textContent('#planWeek')));
check('today shows Strength A with a Start button', /Strength A/.test(await p.textContent('.pl-card h2')));
check('no text inputs on Today', (await p.locator('input[type=text], input[type=number], textarea').count()) === 0);
await shot(p, '2-today');
await p.locator('.pl-card [data-act=plan-open]').first().click();
const figs = await p.evaluate(() => [...new Set(window.__erg.PLAN.guided({ type: 'strength', which: 'A', week: 1 }, {}).map(s => s.fig))].filter(k => FIG.has(k)).length);
check('session page shows a figure for each move that has one', (await p.locator('.fg-strip svg.fig').count()) === figs);
check('the preview list uses still figures', (await p.locator('.fg-strip animate').count()) === 0);
check('session page says what each move is for', (await p.locator('.steps .why').count()) === 6);
check('session page lists each exercise with its time', await scr(p) === 'session' && /Split Squat · 2 × 8 each side · about \d+ min/.test(await p.textContent('.steps')) && /About \d+ min/.test(await p.textContent('.screen')));
await shot(p, '3-session');
await p.getByRole('button', { name: 'Start', exact: true }).click();
const visibleTiles = () => p.evaluate(() => [...document.querySelectorAll('.tile')].filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.height > 150; }).length);
check('four exercise tiles visible at once, one current', await scr(p) === 'guide' && await visibleTiles() === 4 && (await p.locator('.tile.cur').count()) === 1);
const shown = await p.evaluate(() => [...document.querySelectorAll('.tile')].map(e => e.dataset.block));
check('tiles show time estimates', /about \d+ min/.test(await p.textContent('.tile.cur')));
const moving = () => p.evaluate(() => [...document.querySelectorAll('.tile')].map(e => [e.classList.contains('cur'), !!e.querySelector('animate, animateTransform, animateMotion'), !!e.querySelector('svg.fig')]));
const tiles = await moving();
check('at most one tile is animated, the current one, and every tile has a figure', shown.length === 4 && tiles.filter(x => x[1]).length === 1 && tiles.every(x => x[0] === x[1] && x[2]), JSON.stringify(tiles));
await p.waitForFunction(() => { const g = window.__erg.ui.g; return g.steps[g.i].block === 'splitsquat0' && !g.steps[g.i].rest; }, null, { timeout: 60000, polling: 50 });
check('current tile is Split Squat with the suggested weight', /Split Squat/.test(await p.textContent('.tile.cur')) && (await p.textContent('#gW')).trim() === '15 lb');
await shot(p, '4-strength');
await p.locator('#gPause').click();
const held = await p.evaluate(() => window.__erg.ui.g.left);
await p.waitForTimeout(500);
check('pause holds the clock', await p.evaluate(() => window.__erg.ui.g.left) === held);
await p.locator('#gPlus').click();
check('+15 s adds time', Math.abs(await p.evaluate(() => window.__erg.ui.g.left) - held - 15) < 0.01);
await p.locator('#gGo').click();
const after = await p.evaluate(() => { const g = window.__erg.ui.g; return [g.steps[g.i].block, g.steps[g.i].setNo, !!g.steps[g.i].rest]; });
check('Skip goes to the next set', after[0] === 'splitsquat0' && after[1] === 2 && !after[2], after.join());
await p.locator('#gBack').click();
check('Back restarts the current set', await p.evaluate(() => { const g = window.__erg.ui.g; return g.steps[g.i].setNo === 2 && g.left === g.steps[g.i].dur; }));

// the whole session with no clicks after Start
p = await open('sim=1&speed=60&home=1&date=2027-01-01');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
const est = await p.evaluate(() => window.__erg.PLAN.secondsOf(window.__erg.ui.g.steps));
await p.waitForFunction(() => window.__erg.state.screen === 'gdone', null, { timeout: 120000, polling: 100 });
const took = await p.evaluate(() => window.__erg.ui.g.elapsed);
check('Strength A runs to the end with zero clicks, within 5% of the estimate', Math.abs(took - est) / est < 0.05, took + ' vs ' + est);
check('finishing ticks the session off', await p.evaluate(() => !!window.__erg.plan.done['w01-fri-str']));
check('voice names the exercise, halfway, switch sides and what is next', await p.evaluate(() => { const t = window.__erg.spoken.join('|'); return /Single-Leg Glute Bridge\. 1 set of 8 each side/.test(t) && /Halfway/.test(t) && /Switch sides/.test(t) && /Rest\. Next: Split Squat, two dumbbells, 15 pounds each/.test(t); }));
check('one end screen asks about every dumbbell exercise, default right', (await p.locator('.felt-row').count()) === 4 && (await p.locator('.felt-row .btn.on').allTextContents()).join() === 'Right,Right,Right,Right');
await shot(p, '4b-felt');
await p.locator('[data-act=g-felt][data-ex=splitsquat0][data-v="1"]').click();
await p.getByRole('button', { name: 'Done', exact: true }).click();
check('"easy" raises next time’s weight, the rest stay', await p.evaluate(() => window.__erg.plan.weights.splitsquat0.w === 17.5 && window.__erg.plan.weights.rdl.w === 20));
check('Today says done and names tomorrow', /Done for today/.test(await p.textContent('body')) && /Tomorrow: Bike: Ramp Test/.test(await p.textContent('body')));
await p.reload();
check('progress survives a reload', /Done ✓/.test(await p.textContent('.pl-card')));

// 2b. Heavy phase: one side, change over, other side
p = await open('sim=1&speed=20&home=1&date=2027-03-04');
await p.locator('.pl-card [data-act=plan-open]').first().click();
check('week 10 is hips, trunk and shoulders, with the weight note', /Hips, trunk, shoulders/.test(await p.textContent('.screen')) && /last rep is hard but clean/.test(await p.textContent('.note')));
await p.getByRole('button', { name: 'Start', exact: true }).click();
const jump = fn => p.evaluate(src => { const g = window.__erg.ui.g, i = g.steps.findIndex(eval(src)); g.paused = false; document.querySelector('#gPause').click(); while (g.i < i) document.querySelector('#gGo').click(); }, fn);
await jump('s => s.block === "slsquat" && !s.rest');
check('left side first, bodyweight to start', /LEFT SIDE/.test(await p.textContent('.tile.cur .t-head')) && (await p.textContent('#gW')).trim() === 'bodyweight');
await p.locator('#gGo').click();
check('Skip goes to the 15 s changeover, the set not yet done', /SWITCH SIDES/.test(await p.textContent('.tile.cur .t-head')) && (await p.locator('.tile.cur .t-dots i.full').count()) === 0);
await p.locator('#gGo').click();
check('then the right side of the same set', /SET 1 OF 3 · RIGHT SIDE/.test(await p.textContent('.tile.cur .t-head')));
await p.locator('[data-act=g-w][data-d="1"]').click();
check('the first step up from bodyweight is 5 lb', (await p.textContent('#gW')).trim() === '5 lb');
await p.locator('[data-act=g-w][data-d="-1"]').click();
check('and back down again', (await p.textContent('#gW')).trim() === 'bodyweight');
await p.locator('#gGo').click();
check('Skip on the second side goes on to set 2, left', await p.evaluate(() => { const g = window.__erg.ui.g, st = g.steps[g.i]; return st.block === 'slsquat' && st.setNo === 2 && st.side === 'Left side' && g.steps[g.i - 1].dur === 75; }));
await shot(p, '4c-heavy');

// 3. Saturday Jan 2: the ramp test from the plan
p = await open('sim=1&speed=120&home=1&date=2027-01-02');
await p.locator('.pl-card [data-act=plan-open]').first().click();
check('bike session opens the ride preview with a way back to Today', await scr(p) === 'preview' && /‹ Today/.test(await p.textContent('.topbar')));
await p.getByRole('button', { name: 'Connect trainer' }).click();
await p.getByRole('button', { name: 'Demo trainer' }).click();
await p.getByRole('button', { name: 'Continue' }).click();
check('Continue returns to the planned ride', await scr(p) === 'preview');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('ramp test starts without an FTP', await scr(p) === 'ride');
await p.waitForFunction(() => window.__erg.state.ride.elapsed > 330, null, { timeout: 60000, polling: 100 });
await p.evaluate(() => window.__erg.finish());
check('finished ride ticks the plan', await p.evaluate(() => !!window.__erg.plan.done['w01-sat-bike']));
await p.getByRole('button', { name: 'Done' }).click();
check('Done goes back to Today', await scr(p) === 'today');

// 4. Run: timed blocks with treadmill speeds, no treadmill; portrait
p = await open('sim=1&speed=60&home=1&date=2027-01-19', { width: 768, height: 1024 });
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.locator('[data-act=plan-mph][data-d="0.1"]').click();
check('easy speed stepper', (await p.textContent('#easyMph')).trim() === '5.1 mph');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('run starts easy, shifted by the setting', /EASY RUN/.test(await p.textContent('.g-head')) && /5\.1 mph/.test(await p.textContent('.g-title')));
check('voice says the actual speed', await p.evaluate(() => /Treadmill at 5\.1/.test(window.__erg.spoken.join('|'))));
check('no treadmill: distance is labelled as an estimate', /mi est\./.test(await p.textContent('#gBeltLine')) && (await p.locator('#gSet').count()) === 0);
await shot(p, '5-run-portrait');
await p.locator('#gPause').click();
const t0 = await p.evaluate(() => window.__erg.ui.g.left);
await p.waitForTimeout(600);
check('pause holds the clock', Math.abs((await p.evaluate(() => window.__erg.ui.g.left)) - t0) < 0.01);
await p.locator('#gPause').click();
await p.waitForFunction(() => /STRIDE/.test(document.querySelector('.g-head').textContent), null, { timeout: 60000, polling: 50 });
check('strides at the shifted speed', /6\.6 mph/.test(await p.textContent('.g-title')));
await p.waitForFunction(() => window.__erg.state.screen === 'gdone', null, { timeout: 90000, polling: 250 });
check('run finishes by itself, hip reset included, and is ticked', await p.evaluate(() => !!window.__erg.plan.done['w04-tue-run'] && /Hip flexor stretch/.test(window.__erg.spoken.join('|'))));
await p.getByRole('button', { name: 'Back to Today' }).click();
await p.getByRole('button', { name: 'History' }).click();
check('the run is in History with an estimated distance', /25 min with 4 strides/.test(await p.textContent('.list')) && /mi est\./.test(await p.textContent('.list')));
await p.locator('[data-act=open-ride]').first().click();
const [tcx] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export TCX' }).click()]);
const xml = fs.readFileSync(await tcx.path(), 'utf8');
check('run exports as TCX Running with distance', xml.includes('Sport="Running"') && (xml.match(/<DistanceMeters>/g) || []).length > 100);

// 4b. Demo treadmill: belt readings, and the Set button only with the setting on
p = await open('sim=1&speed=10&home=1&date=2027-01-19');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: /Connect Treadmill/ }).click();
await p.getByRole('button', { name: 'Demo treadmill' }).click();
check('one plain line about the treadmill', /It says it accepts speed changes from an app\./.test(await p.textContent('#status')));
await p.getByRole('button', { name: 'Continue' }).click();
check('Continue returns to the run', await scr(p) === 'session');
await p.getByRole('button', { name: 'Start', exact: true }).click();
await p.waitForFunction(() => document.querySelector('#gBelt') && document.querySelector('#gBelt').className === 'on', null, { timeout: 30000, polling: 100 });
check('belt speed beside target, highlighted when matching; real distance', !/est\./.test(await p.textContent('#gBeltLine')));
check('setting off: no Set button, no writes', (await p.locator('#gSet').count()) === 0 && await p.evaluate(() => window.__erg.state.treadmill.log.length === 0));

p = await open('sim=1&speed=10&home=1&date=2027-01-19');
await p.getByRole('button', { name: 'Connect', exact: true }).click();
await p.getByRole('button', { name: 'Demo treadmill' }).click();
await p.locator('[data-act=toggle][data-k=tmControl]').click();
await p.getByRole('button', { name: 'Continue' }).click();
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('setting on: nothing written before the tap', await p.evaluate(() => window.__erg.state.treadmill.log.length === 0));
await p.locator('#gSet').click();
check('the tap sends the target speed', await p.evaluate(() => { const l = window.__erg.state.treadmill.log; return l.length === 2 && l[1].op === 2 && l[1].mph === 5; }));

p = await open('sim=1&speed=4&home=1&date=2027-01-01');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
await p.waitForFunction(() => window.__erg.ui.g.i >= 1, null, { timeout: 30000 });
check('3-2-1 beeps before a timed block ends', await p.evaluate(() => window.__erg.testLog.beeps === 3));

// 5. Ending early does not tick; swim checklist; race day; rest day; week browsing
p = await open('sim=1&speed=60&home=1&date=2027-04-12');
check('first swim day has swim and strength', /Swim: 400 yards/.test(await p.textContent('body')) && /Strength A/.test(await p.textContent('body')));
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('swim is a checklist', /50 yards/.test(await p.textContent('.g-reps')));
await shot(p, '6-swim');
await p.locator('#gEnd').click();
check('End needs a second tap', await scr(p) === 'guide' && /End now\?/.test(await p.textContent('#gEnd')));
await p.locator('#gEnd').click();
check('stopping early does not tick it off', await scr(p) === 'gdone' && await p.evaluate(() => !window.__erg.plan.done['w16-mon-swim']) && /Stopped early/.test(await p.textContent('h1')));
p = await open('sim=1&home=1&date=2027-01-08');
check('Friday is a rest day', /Rest day/.test(await p.textContent('body')));
check('missed sessions are listed', /Missed this week/.test(await p.textContent('body')));
await p.locator('[data-act=plan-week][data-d="1"]').click();
check('can browse to next week', /Week 3 · Base 1/.test(await p.textContent('body')));
p = await open('sim=1&home=1&date=2027-06-13');
check('race day', /RACE: Pigman Sprint/.test(await p.textContent('.pl-card h2')) && /0 days to the Pigman/.test(await p.textContent('#planFocus')));
await shot(p, '7-race');
p = await open('sim=1&home=1&date=2027-06-20');
check('after the race the plan says so', /The plan is finished/.test(await p.textContent('body')));
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.getByRole('button', { name: /calendar/ }).click()]);
check('calendar file downloads', /\.ics$/.test(dl.suggestedFilename()));

// 6. The old harness entry point still lands on Connect
p = await open('sim=1');
check('bare ?sim=1 still opens on Connect', await scr(p) === 'connect');

// ===========================================================================
// 7. Feedback, heart rate, the adapting plan, weekly review, T2, race plan, ERG toggle, old data
// ===========================================================================
const done = pg => pg.waitForFunction(() => window.__erg.state.screen === 'gdone', null, { timeout: 120000, polling: 100 });
const startRun = async pg => { await pg.locator('.pl-card.sp-run [data-act=plan-open]').first().click(); await pg.getByRole('button', { name: 'Start', exact: true }).click(); };
// write app data, then reload so the app reads it the way it would after days away
async function seed(pg, { plan, prefs, rides }) {
  await pg.waitForFunction(() => window.__erg.ui.ready);               // let start-up finish saving before writing over it
  await pg.evaluate(async ({ plan, prefs, rides }) => {
    if (plan) localStorage.setItem('erg.plan.v1', JSON.stringify(plan));
    if (prefs) localStorage.setItem('erg.v1', JSON.stringify(prefs));
    if (!rides) return;
    const db = await new Promise((res, rej) => { const q = indexedDB.open('erg', 1); q.onupgradeneeded = () => { q.result.createObjectStore('rides', { keyPath: 'id' }); q.result.createObjectStore('samples'); };
      q.onsuccess = () => res(q.result); q.onerror = rej; });
    const tx = db.transaction('rides', 'readwrite');
    for (const r of rides) tx.objectStore('rides').put(r);
    await new Promise(res => { tx.oncomplete = res; });
  }, { plan, prefs, rides });
  await pg.reload();
}
const rec = (day, o) => Object.assign({ id: Date.parse(day + 'T12:00:00'), startedAt: Date.parse(day + 'T12:00:00'), day, name: 'Saved ' + day, workoutId: 'x', duration: 1500,
  m: { avgPower: 150, maxHr: 150, np: 150, tss: 30 }, segments: [] }, o);
const runRec = (day, o) => rec(day, Object.assign({ kind: 'run', cat: 'run', dist: 3000, runType: 'long' }, o));
const prefs = extra => Object.assign({ ftp: 250, ftpSource: { kind: 'ramp', date: Date.parse('2027-01-02T12:00:00') }, settings: {} }, extra);

// feel prompt on a run, stored with the record; drift and efficiency stored; easy ceiling warns once
p = await open('sim=1&speed=60&home=1&date=2027-01-03');
await seed(p, { prefs: prefs(), rides: [rec('2027-01-02', { kind: 'ramp', cat: 'test', m: { avgPower: 200, maxHr: 190, np: 200, tss: 30 } })] });
await p.getByRole('button', { name: 'Settings' }).click();
check('ceiling defaults to 77% of the test maximum, labelled', (await p.textContent('#ceilVal')) === '146' && /est\. from your test/.test(await p.textContent('#ceilWhy')));
await p.locator('[data-act=ceil-step][data-d="5"]').click(); await p.locator('[data-act=ceil-step][data-d="-1"]').click();
check('ceiling steps by 5 and 1 and is stored', (await p.textContent('#ceilVal')) === '150' && await p.evaluate(() => JSON.parse(localStorage.getItem('erg.v1')).hrCeil.bpm === 150));
await shot(p, 'settings-ceiling');
await p.goto(base + '?sim=1&speed=60&home=1&date=2027-01-03');
await startRun(p);
await p.evaluate(() => window.__erg.setHr(170));
await done(p);
const warnings = await p.evaluate(() => window.__erg.spoken.filter(t => t === 'Heart rate is above easy. Slow the belt by 0.2.').length);
check('run over the ceiling: warned, no more than once every 5 minutes (20 min run)', warnings >= 1 && warnings <= 4, warnings);
check('run summary asks how it felt', (await p.locator('#feel .btn').count()) === 3);
await p.getByRole('button', { name: 'Hard', exact: true }).click();
await p.waitForFunction(() => window.__erg.ui.history.some(h => h.kind === 'run' && h.feel === 'hard'), null, { timeout: 5000 });
const saved = await p.evaluate(() => window.__erg.ui.history.find(h => h.kind === 'run'));
check('feel, drift and metres per beat are stored with the run', saved.feel === 'hard' && saved.drift === 0 && saved.mpb > 0.5 && saved.runType === 'easy' && saved.day === '2027-01-03', JSON.stringify(saved));

// interval runs never get the warning
p = await open('sim=1&speed=60&home=1&date=2027-03-02');
await p.evaluate(() => window.__erg.setHr(170));
await seed(p, { prefs: prefs({ hrCeil: { on: true, bpm: 130 } }), plan: { done: { x: { at: 1, mins: 30, day: '2027-03-01' } }, weights: {}, easyMph: 5 } });
await p.evaluate(() => window.__erg.setHr(170));
await startRun(p);
await done(p);
check('no ceiling warning on an interval run', await p.evaluate(() => !window.__erg.spoken.some(t => /above easy/.test(t))));

// endurance ride: one warning eases 5%
p = await open('sim=1&speed=30&home=1&date=2027-01-06');
await seed(p, { prefs: prefs({ hrCeil: { on: true, bpm: 140 } }), plan: { done: { x: { at: 1, mins: 30, day: '2027-01-05' } }, weights: {}, easyMph: 5 } });
const rideOn = async pg => { await pg.evaluate(() => { window.__erg.ui.planSession = null; }); await pg.evaluate(() => window.__erg.startWorkout('end45')); };
await rideOn(p);
await p.evaluate(() => window.__erg.setHr(160));
await p.waitForFunction(() => window.__erg.state.ride.elapsed > 200, null, { timeout: 60000, polling: 100 });
const eased = await p.evaluate(() => ({ s: window.__erg.state.ride.scale, n: window.__erg.spoken.filter(t => t === 'Heart rate is above easy. Ease 5 percent.').length, toast: document.getElementById('toast').textContent }));
check('ride: warned once and eased by 5%', eased.n === 1 && eased.s === 0.95, JSON.stringify(eased));
await p.evaluate(() => { window.__erg.setHr(null); window.__erg.finish(); });
check('ride summary asks how it felt', (await p.locator('#feel .btn').count()) === 3);
await p.getByRole('button', { name: 'About right' }).click();
await p.waitForFunction(() => window.__erg.ui.history.some(h => h.feel === 'right'), null, { timeout: 5000 });
check('ride feel is stored', true);

// ERG toggle on the ride screen
p = await open('sim=1&speed=20&home=1&date=2027-01-06');
await seed(p, { prefs: prefs() });
await rideOn(p);
check('ERG shows On', (await p.textContent('#bErg')) === 'ERG On');
await p.waitForFunction(() => window.__erg.state.ride.elapsed > 320, null, { timeout: 60000, polling: 100 });
const n0 = await p.evaluate(() => window.__erg.state.trainer.log.length);
await p.locator('#bErg').click();
await p.waitForFunction(() => window.__erg.state.ride.elapsed > 400);
const off = await p.evaluate(n => window.__erg.state.trainer.log.slice(n), n0);
check('ERG off: sim at 1% grade, no watts sent', off.length >= 1 && off.every(e => e.kind === 'sim') && off[0].value === 1, JSON.stringify(off));
check('ERG off: grade buttons, target still on screen', (await p.textContent('#bP')) === 'Grade +0.5' && /^\d+$/.test(await p.textContent('#vT')) && /ERG Off/.test(await p.textContent('#rBadge')));
await p.locator('#bP').click();
await p.waitForTimeout(600);
await shot(p, 'ride-erg-off');
await p.setViewportSize({ width: 768, height: 1024 });
await shot(p, 'ride-erg-off-portrait');
const n1 = await p.evaluate(() => window.__erg.state.trainer.log.length);
await p.locator('#bErg').click();
const back = await p.evaluate(n => window.__erg.state.trainer.log.slice(n), n1);
check('ERG on: the watts target goes out at once', back.length === 1 && back[0].kind === 'erg' && back[0].value === Math.round(0.68 * 250), JSON.stringify(back));
await p.locator('#bErg').click();
await p.evaluate(() => window.__erg.finish());
await p.evaluate(() => window.__erg.startWorkout('end45'));
check('ERG resets to On at each new ride', (await p.textContent('#bErg')) === 'ERG On');
await p.evaluate(() => window.__erg.startWorkout('ramp'));
check('no ERG button in the Ramp Test', await p.locator('#bErg').isHidden());

// T2: stops on the button, and on belt speed
p = await open('sim=1&speed=10&home=1&date=2027-05-29');
await seed(p, { prefs: prefs(), plan: { done: { x: { at: 1, mins: 1, day: '2027-05-27' } }, weights: {}, easyMph: 5 } });
check('race rehearsal day uses the new ride', /Race rehearsal ride/.test(await p.textContent('body')));
await p.locator('.pl-card.sp-bike [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Connect trainer' }).click();
await p.getByRole('button', { name: 'Demo trainer' }).click();
await p.getByRole('button', { name: 'Continue' }).click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
await p.evaluate(() => window.__erg.finish());
check('T2 stopwatch starts when the ride ends', (await p.locator('#t2Clock').count()) === 1);
await p.waitForTimeout(1500);
const ran = await p.textContent('#t2Clock');
check('T2 stopwatch runs', ran !== '0:00', ran);
await shot(p, 't2');
await p.setViewportSize({ width: 768, height: 1024 });
await shot(p, 't2-portrait');
await p.getByRole('button', { name: 'I’m running' }).click();
check('the button stops T2, stores it and opens the brick run', await scr(p) === 'session' && /Brick run/.test(await p.textContent('h1')) && await p.evaluate(() => window.__erg.plan.t2['2027-05-29'] >= 10));
check('brick run: first 10 minutes at race speed', /Run steady 10:00 @ 6\.3 mph/.test(await p.textContent('.steps')), await p.textContent('.steps'));
await p.goto(base + '?sim=1&speed=10&home=1&date=2027-05-15');
await p.waitForSelector('#sheet:not([hidden])', { timeout: 5000 });     // nothing done before this date: the away sheet is up
await p.getByRole('button', { name: 'Carry on as planned' }).click();
await p.getByRole('button', { name: 'Connect', exact: true }).click();
await p.getByRole('button', { name: 'Demo treadmill' }).click();
await p.evaluate(() => { window.__erg.ui.workoutId = 'end45'; window.__erg.startWorkout('end45'); window.__erg.finish(); });
await p.evaluate(() => window.__erg.state.treadmill.emit('data', { mph: 2.9 }));
check('T2 keeps running under 3.0 mph', await p.evaluate(() => window.__erg.ui.t2.sec === null));
await p.waitForTimeout(500);
await p.evaluate(() => window.__erg.state.treadmill.emit('data', { mph: 3.2 }));
check('belt over 3.0 mph stops T2 and stores it', await p.evaluate(() => window.__erg.ui.t2.sec > 0 && window.__erg.plan.t2['2027-05-15'] > 0) && /Open the brick run/.test(await p.textContent('#t2')));

// time away
const awaySeed = last => ({ prefs: prefs(), plan: { done: { x: { at: 1, mins: 30, day: last } }, weights: {}, easyMph: 5 } });
p = await open('sim=1&home=1&date=2027-03-17');                          // week 12
await seed(p, awaySeed('2027-03-07'));
await p.waitForSelector('#sheet:not([hidden])', { timeout: 5000 });
check('10 days away: one sheet, repeat the last week', /You have been away 10 days\./.test(await p.textContent('#sheet')) && /This week repeats week 10’s load/.test(await p.textContent('#sheet')), await p.textContent('#sheet'));
await shot(p, 'away-sheet');
await p.setViewportSize({ width: 768, height: 1024 });
await shot(p, 'away-sheet-portrait');
await p.getByRole('button', { name: 'Ease back in' }).click();
check('ease back in: remap stored and shown', await p.evaluate(() => window.__erg.plan.remap[12] === 10) && /come from week 10/.test(await p.textContent('#easing')));
await p.reload(); await p.waitForTimeout(500);
check('the sheet shows only once', await p.locator('#sheet').isHidden());
p = await open('sim=1&home=1&date=2027-03-17');
await seed(p, awaySeed('2027-02-15'));
await p.waitForSelector('#sheet:not([hidden])', { timeout: 5000 });
check('30 days away: steps back and rejoins', /steps back to week 8/.test(await p.textContent('#sheet')), await p.textContent('#sheet'));
await p.getByRole('button', { name: 'Carry on as planned' }).click();
check('carry on: nothing changes', await p.evaluate(() => Object.keys(window.__erg.plan.remap).length === 0));
p = await open('sim=1&home=1&date=2027-05-26');                          // week 22
await seed(p, awaySeed('2027-05-01'));
await p.waitForSelector('#awayLine', { timeout: 5000 });
check('from week 22: no sheet, just advice', await p.locator('#sheet').isHidden() && /keep the next sessions easy/.test(await p.textContent('#awayLine')));

// missed sessions
p = await open('sim=1&home=1&date=2027-03-03');                          // Wednesday of week 10
await seed(p, { prefs: prefs(), plan: { done: { x: { at: 1, mins: 30, day: '2027-02-28' } }, weights: {}, easyMph: 5 } });
await p.waitForSelector('#missed', { timeout: 5000 });
check('missed strip lists Monday and Tuesday, offers tomorrow for hard ones', (await p.locator('.miss').count()) === 2 && (await p.locator('[data-act=miss-do]').allTextContents()).join() === 'Do tomorrow,Do tomorrow',
  (await p.locator('.miss').allTextContents()).join(' / '));
await shot(p, 'missed');
await p.locator('#missed').scrollIntoViewIfNeeded(); await shot(p, 'missed-strip');
await p.setViewportSize({ width: 768, height: 1024 });
await shot(p, 'missed-strip-portrait');
await p.locator('[data-act=miss-do][data-id=w10-mon-str]').click();
check('moved as a move, and the other hard one can no longer be offered', await p.evaluate(() => window.__erg.plan.moves['w10-mon-str'] === '2027-03-04') && (await p.locator('.miss').count()) === 1 && (await p.locator('[data-act=miss-do]').count()) === 0);
await p.locator('[data-act=miss-skip]').click();
check('skip clears the strip', (await p.locator('#missed').count()) === 0);

// pace gate on a Monday, and a hand change clearing it
p = await open('sim=1&home=1&date=2027-02-01');                          // Monday of week 6
await seed(p, { prefs: prefs(), plan: { done: { x: { at: 1, mins: 30, day: '2027-01-31' } }, weights: {}, easyMph: 5 }, rides: [runRec('2027-01-31', { drift: 8, feel: 'right', mpb: 1.1 })] });
await p.waitForSelector('#gateLine', { timeout: 5000 });
check('Monday shows the pace decision and why', (await p.textContent('#gateLine')) === 'Easy pace stays at 5.0 this week: your last long run’s heart rate drifted 8%.', await p.textContent('#gateLine'));
await shot(p, 'monday');
await p.locator('[data-act=plan-open][data-id=w06-mon-str]').first().click();
await p.locator('[data-act=plan-home]').click();
await p.locator('[data-act=plan-open][data-id=w06-tue-run]').first().click();
check('the held week runs 0.2 slower, and says so', /@ 5\.0 mph/.test(await p.textContent('.steps')) && /held 0\.2 mph/.test(await p.textContent('.screen')), await p.textContent('.steps'));
await p.locator('[data-act=plan-mph][data-d="0.1"]').click();
check('the easy-pace buttons override: hold cleared, shown speed moves by 0.1', (await p.textContent('#easyMph')).trim() === '5.1 mph' && /@ 5\.1 mph/.test(await p.textContent('.steps')) && await p.evaluate(() => window.__erg.gate().lag === 0), await p.textContent('.steps'));

// weekly review, empty and seeded
p = await open('sim=1&home=1&date=2027-01-06');
await p.getByRole('button', { name: 'This week' }).click();
const emptyText = await p.textContent('#review');
check('review renders with no data', /A line will show here after an easy run/.test(emptyText) && /will show here after a Ramp Test/.test(emptyText) && /Your times will show here/.test(emptyText) && !/NaN|undefined|null/.test(emptyText), emptyText);
await shot(p, 'review-empty');
p = await open('sim=1&home=1&date=2027-03-07');                          // Sunday of week 10
const weeks = ['2027-02-07', '2027-02-14', '2027-02-21', '2027-02-28', '2027-03-06'];
await seed(p, { prefs: prefs({ ftpHistory: [{ ftp: 235, at: Date.parse('2027-01-02T12:00:00'), kind: 'ramp' }, { ftp: 250, at: Date.parse('2027-02-19T12:00:00'), kind: 'ramp' }] }),
  plan: { done: { 'w10-mon-str': { at: 1, mins: 38, day: '2027-03-01' }, 'w10-tue-run': { at: 1, mins: 37, day: '2027-03-02' }, 'w10-wed-bike': { at: 1, mins: 60, day: '2027-03-03' } }, weights: { splitsquat: { w: 30, at: 1 } }, easyMph: 5,
    t2: { '2027-03-06': 118, '2027-02-27': 141 }, weightLog: [{ ex: 'splitsquat', from: 25, to: 30, day: '2027-03-01' }, { ex: 'stepup', from: 20, to: 17.5, day: '2027-03-01' }] },
  rides: weeks.map((d, i) => runRec(d, { drift: 3 + i * 0.7, mpb: 1.08 + i * 0.03, feel: 'right' })).concat(weeks.map((d, i) => rec(d, { id: 1000 + i, kind: 'workout', cat: 'endurance', ef: 1.2 + i * 0.04 }))) });
await p.waitForSelector('#weekCard', { timeout: 5000 });
check('Sunday shows the review card', /This week in review/.test(await p.textContent('#weekCard')));
await shot(p, 'sunday');
await p.locator('#weekCard').click();
const full = await p.textContent('#review');
check('review shows planned and done, FTP history, trends, drift, weights, T2 and next week', /3 of \d/.test(full) && /250 W/.test(full) && (await p.locator('.spark svg').count()) === 2 && (await p.locator('#rvDrift li').count()) === 3 &&
  /Up/.test(await p.textContent('#rvStr')) && /Down/.test(await p.textContent('#rvStr')) && /1:58/.test(await p.textContent('#rvT2')) && /Week 11/.test(await p.textContent('#rvNext')) && !/NaN|undefined/.test(full), full);
await p.screenshot(SHOTS ? { path: path.join(SHOTS, 'review.png'), fullPage: true } : {});
await p.setViewportSize({ width: 768, height: 1024 });
await p.screenshot(SHOTS ? { path: path.join(SHOTS, 'review-portrait.png'), fullPage: true } : {});

// race plan: locked, then numbers
p = await open('sim=1&home=1&date=2027-05-09');
await p.getByRole('button', { name: /Race plan \(week 20\)/ }).click();
check('race plan locked before week 20, says when', /Unlocks Monday, May 10 \(week 20\)/.test(await p.textContent('#race')) && (await p.locator('#raceBike').count()) === 0);
p = await open('sim=1&home=1&date=2027-05-10');
await seed(p, { prefs: prefs(), plan: { done: { x: { at: 1, mins: 30, day: '2027-05-09' } }, weights: {}, easyMph: 5, t2: { '2027-05-01': 95 }, swim750: { sec: 900, day: '2027-05-09' } } });
await p.getByRole('button', { name: 'Race plan', exact: true }).first().click();
const race = await p.textContent('#race');
check('race plan numbers', /220 to 230 W/.test(race) && /flat road, no wind/.test(race) && /6\.3 mph/.test(race) && /29:45/.test(race) && /10:56/.test(race) && /1:35/.test(race) && /estimate/i.test(await p.textContent('#raceTotal')), race);
await p.screenshot(SHOTS ? { path: path.join(SHOTS, 'race-plan.png'), fullPage: true } : {});
await p.setViewportSize({ width: 768, height: 1024 });
await p.screenshot(SHOTS ? { path: path.join(SHOTS, 'race-plan-portrait.png'), fullPage: true } : {});

// swim: 750 time stepper, open water switch
p = await open('sim=1&speed=60&home=1&date=2027-05-27');
await p.locator('.pl-card.sp-swim [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Open water' }).click();
check('open-water checklist and safety line', /below 60 F/.test(await p.textContent('.screen')) && /3 deep-water starts/i.test(await p.textContent('.steps')) && /T1 walk-through/.test(await p.textContent('.steps')));
await shot(p, 'open-water');
await p.getByRole('button', { name: 'Pool', exact: true }).click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
while (await scr(p) === 'guide') await p.locator('#gGo').click();
await p.locator('[data-act=swim-step][data-d="-60"]').click();
await p.getByRole('button', { name: 'Save this time' }).click();
check('750 time saved from the done screen', await p.evaluate(() => window.__erg.plan.swim750.sec === 960));
await shot(p, 'swim-time');

// data written by the previous version of the app still loads
const legacy = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/legacy-state.json'), 'utf8'));
p = await open('sim=1&home=1&date=2027-01-05');
await p.waitForFunction(() => window.__erg.ui.ready);
await p.evaluate(async d => {
  localStorage.clear();
  for (const [k, v] of Object.entries(d.localStorage)) localStorage.setItem(k, v);
  const db = await new Promise((res, rej) => { const q = indexedDB.open('erg', 1); q.onupgradeneeded = () => { q.result.createObjectStore('rides', { keyPath: 'id' }); q.result.createObjectStore('samples'); };
    q.onsuccess = () => res(q.result); q.onerror = rej; });
  const tx = db.transaction(['rides', 'samples'], 'readwrite');
  for (const r of d.rides) { tx.objectStore('rides').put(r); tx.objectStore('samples').put(d.samples[r.id], r.id); }
  await new Promise(res => { tx.oncomplete = res; });
}, legacy);
await p.reload(); await p.waitForTimeout(500);
const old = JSON.parse(legacy.localStorage['erg.plan.v1']);
check('old plan data loads unchanged', await p.evaluate(o => { const pl = window.__erg.plan; return JSON.stringify(pl.done) === JSON.stringify(o.done) && JSON.stringify(pl.weights) === JSON.stringify(o.weights) && pl.easyMph === o.easyMph && window.__erg.state.ftp > 0; }, old));
if (await p.locator('#sheet').isVisible()) await p.getByRole('button', { name: 'Carry on as planned' }).click();
await p.getByRole('button', { name: 'History' }).click();
check('old rides and runs show in History', (await p.locator('.list .item').count()) === legacy.rides.length);
for (let i = 0; i < legacy.rides.length; i++) {
  await p.locator('.list .item').nth(i).click();
  await p.waitForFunction(() => window.__erg.state.screen === 'summary');
  check('old record ' + (i + 1) + ' opens', !/NaN|undefined/.test(await p.textContent('.screen')), await p.textContent('.screen'));
  await p.getByRole('button', { name: 'Back' }).click();
}
await p.goto(base + '?sim=1&home=1&date=2027-01-05');
await p.getByRole('button', { name: 'This week' }).click();
check('review works on old data, FTP history seeded from it', new RegExp(JSON.parse(legacy.localStorage['erg.v1']).ftp + ' W').test(await p.textContent('#rvFtp')));

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
